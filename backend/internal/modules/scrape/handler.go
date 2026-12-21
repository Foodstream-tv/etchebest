package scrape

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	neturl "net/url"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

type RecipeScrapeResponse struct {
	Title        string   `json:"title"`
	Description  string   `json:"description"`
	Ingredients  []string `json:"ingredients"`
	Steps        []string `json:"steps"`
	PrepTimeMins int      `json:"prep_time_mins"`
	CookTimeMins int      `json:"cook_time_mins"`
	RestTimeMins int      `json:"rest_time_mins"`
	Utensils     []string `json:"utensils"`
	Image        string   `json:"image,omitempty"`
}

func parseISODuration(d string) int {
	var hours, minutes int
	if _, err := fmt.Sscanf(d, "PT%dH%dM", &hours, &minutes); err == nil {
		return hours*60 + minutes
	}
	if _, err := fmt.Sscanf(d, "PT%dM", &minutes); err == nil {
		return minutes
	}
	if _, err := fmt.Sscanf(d, "PT%dH", &hours); err == nil {
		return hours * 60
	}
	return 0
}

var (
	jsonLdRegex     = regexp.MustCompile(`(?s)<script[^>]*type=["']application(?:/|&#x2F;|&#47;)ld(?:\+|&#x2B;|&#43;)json["'][^>]*>(.*?)</script>`)
	utensilsRegex   = regexp.MustCompile(`class="recipe-utensil__name"[^>]*>([^<]+)`)
	titleRegex      = regexp.MustCompile(`(?i)<title>([^<]+)</title>`)
	stepListRegex   = regexp.MustCompile(`(?s)<div[^>]*class="recipe-step-list__container"[^>]*>(.*?)</div>`)
	singleStepRegex = regexp.MustCompile(`(?s)<p[^>]*class="recipe-step-list__container__step__text"[^>]*>(.*?)</p>`)
	restTimeRegex   = regexp.MustCompile(`(?i)temps de repos\s*:\s*(\d+)\s*min`)
	htmlTagRegex    = regexp.MustCompile(`<[^>]*>`)
	stepPrefixRegex = regexp.MustCompile(`^(?:(?:É|E)tape\s*\d+\s*[:\.\-]\s*|\d+[\.\)\-]\s*)`)
	whitespaceRegex = regexp.MustCompile(`\s+`)
)

func cleanInstruction(s string) string {
	// Strip HTML tags
	s = htmlTagRegex.ReplaceAllString(s, " ")
	// Decode common HTML entities
	s = strings.ReplaceAll(s, "&nbsp;", " ")
	s = strings.ReplaceAll(s, "&#39;", "'")
	s = strings.ReplaceAll(s, "&apos;", "'")
	s = strings.ReplaceAll(s, "&quot;", "\"")
	s = strings.ReplaceAll(s, "&amp;", "&")
	s = strings.ReplaceAll(s, "&eacute;", "é")
	s = strings.ReplaceAll(s, "&egrave;", "è")
	s = strings.ReplaceAll(s, "&agrave;", "à")
	s = strings.ReplaceAll(s, "&ccedil;", "ç")
	s = strings.ReplaceAll(s, "&ugrave;", "ù")
	// Normalize spaces
	s = whitespaceRegex.ReplaceAllString(s, " ")
	s = strings.TrimSpace(s)
	// Strip redundant step prefix e.g. "Étape 1 : "
	s = stepPrefixRegex.ReplaceAllString(s, "")
	return strings.TrimSpace(s)
}

func extractInstructions(raw any) []string {
	var steps []string
	addStep := func(s string) {
		cleaned := cleanInstruction(s)
		if len(cleaned) > 5 {
			steps = append(steps, cleaned)
		}
	}

	switch v := raw.(type) {
	case []any:
		for _, item := range v {
			switch m := item.(type) {
			case string:
				addStep(m)
			case map[string]any:
				if txt, ok := m["text"].(string); ok {
					addStep(txt)
				}
			}
		}
	case string:
		addStep(v)
	}
	return steps
}

const maxPageBytes = 5 << 20 // a recipe page is far below this

// isMarmitonURL accepts only https URLs whose host is marmiton.org or one of its subdomains,
// without credentials in the URL (`https://marmiton.org@evil.test/` has the host evil.test).
func isMarmitonURL(raw string) bool {
	u, err := neturl.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil {
		return false
	}
	host := strings.ToLower(u.Hostname())
	return host == "marmiton.org" || strings.HasSuffix(host, ".marmiton.org")
}

func ScrapeMarmiton() gin.HandlerFunc {
	return func(c *gin.Context) {
		url := c.Query("url")
		if url == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "url parameter is required"})
			return
		}

		// The endpoint is public and fetches the URL server-side: only real marmiton.org pages
		// are allowed, otherwise it becomes a proxy into our own network (SSRF).
		if !isMarmitonURL(url) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "only marmiton.org URLs are supported"})
			return
		}

		// Perform GET request with browser headers to avoid 403 Forbidden
		client := &http.Client{
			Timeout: 15 * time.Second,
			// A redirect must not lead outside Marmiton either.
			CheckRedirect: func(req *http.Request, via []*http.Request) error {
				if len(via) >= 5 {
					return errors.New("too many redirects")
				}
				if !isMarmitonURL(req.URL.String()) {
					return errors.New("redirect outside marmiton.org")
				}
				return nil
			},
		}
		req, err := http.NewRequest("GET", url, nil)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create the request"})
			return
		}

		req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
		req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8")
		req.Header.Set("Accept-Language", "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7")
		req.Header.Set("Cache-Control", "no-cache")
		req.Header.Set("Connection", "keep-alive")

		resp, err := client.Do(req)
		if err != nil {
			log.Printf("scrape: fetching %s: %v", req.URL.Redacted(), err)
			c.JSON(http.StatusBadGateway, gin.H{"error": "failed to fetch the page"})
			return
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Marmiton returned status: %d", resp.StatusCode)})
			return
		}

		bodyBytes, err := io.ReadAll(io.LimitReader(resp.Body, maxPageBytes))
		if err != nil {
			log.Printf("scrape: reading %s: %v", req.URL.Redacted(), err)
			c.JSON(http.StatusBadGateway, gin.H{"error": "failed to read the page"})
			return
		}
		htmlContent := string(bodyBytes)

		// 1. Parse JSON-LD
		var recipeTitle, recipeDesc string
		var ingredients []string
		var steps []string
		var prepTime, cookTime, restTime int

		matches := jsonLdRegex.FindAllStringSubmatch(htmlContent, -1)

		for _, match := range matches {
			if len(match) < 2 {
				continue
			}
			rawJSON := strings.TrimSpace(match[1])

			// Try to parse array or single object
			var parsed any
			if err := json.Unmarshal([]byte(rawJSON), &parsed); err != nil {
				continue
			}

			// Traverse to find @type == "Recipe"
			recipeObj := findRecipeObject(parsed)
			if recipeObj != nil {
				// Title
				if name, ok := recipeObj["name"].(string); ok {
					recipeTitle = name
				}
				// Description
				if desc, ok := recipeObj["description"].(string); ok {
					recipeDesc = desc
				}
				// Note: We deliberately do NOT scrape or host copyrighted images from Marmiton
				// Ingredients
				if ings, ok := recipeObj["recipeIngredient"].([]any); ok {
					for _, ing := range ings {
						if ingStr, ok := ing.(string); ok {
							ingredients = append(ingredients, ingStr)
						}
					}
				}
				// Steps
				if insts, ok := recipeObj["recipeInstructions"]; ok {
					steps = extractInstructions(insts)
				}
				// Times
				if pt, ok := recipeObj["prepTime"].(string); ok {
					prepTime = parseISODuration(pt)
				}
				if ct, ok := recipeObj["cookTime"].(string); ok {
					cookTime = parseISODuration(ct)
				}
				break
			}
		}

		// 2. Parse Utensils using Marmiton classes
		var utensils []string
		utensilsMap := make(map[string]bool)

		utMatches := utensilsRegex.FindAllStringSubmatch(htmlContent, -1)
		for _, utMatch := range utMatches {
			if len(utMatch) >= 2 {
				uName := strings.TrimSpace(utMatch[1])
				if uName != "" && !utensilsMap[strings.ToLower(uName)] {
					utensilsMap[strings.ToLower(uName)] = true
					utensils = append(utensils, uName)
				}
			}
		}

		// Fallback utensils search if none found
		if len(utensils) == 0 {
			commonUtensils := []string{
				"Fouet", "Saladier", "Moule", "Poêle", "Casserole", "Balance",
				"Spatule", "Poche à douille", "Rouleau à pâtisserie", "Tamis", "Mixer",
				"Blender", "Éplucheur", "Planche à découper", "Couteau", "Râpe",
				"Passoire", "Maryse", "Pinceau", "Économe", "Cul de poule", "Louche",
			}
			htmlLower := strings.ToLower(htmlContent)
			for _, ut := range commonUtensils {
				if strings.Contains(htmlLower, strings.ToLower(ut)) {
					if !utensilsMap[strings.ToLower(ut)] {
						utensilsMap[strings.ToLower(ut)] = true
						utensils = append(utensils, ut)
					}
				}
			}
		}

		// Fallback title / description from og:tags if JSON-LD parsing failed
		if recipeTitle == "" {
			if tMatch := titleRegex.FindStringSubmatch(htmlContent); len(tMatch) >= 2 {
				recipeTitle = strings.TrimSpace(tMatch[1])
				// Clean title suffix
				recipeTitle = strings.Split(recipeTitle, " - ")[0]
				recipeTitle = strings.Split(recipeTitle, " : ")[0]
			}
		}

		// Fallback steps extraction from HTML list items if JSON-LD had none
		if len(steps) == 0 {
			if stepListMatch := stepListRegex.FindString(htmlContent); stepListMatch != "" {
				singleMatches := singleStepRegex.FindAllStringSubmatch(stepListMatch, -1)
				for _, sm := range singleMatches {
					if len(sm) >= 2 {
						cleaned := cleanInstruction(sm[1])
						if len(cleaned) > 5 {
							steps = append(steps, cleaned)
						}
					}
				}
			}
		}

		// Fallback rest time search in text
		if rMatches := restTimeRegex.FindStringSubmatch(htmlContent); len(rMatches) >= 2 {
			var rMins int
			if _, err := fmt.Sscanf(rMatches[1], "%d", &rMins); err == nil {
				restTime = rMins
			}
		}

		c.JSON(http.StatusOK, RecipeScrapeResponse{
			Title:        recipeTitle,
			Description:  recipeDesc,
			Ingredients:  ingredients,
			Steps:        steps,
			PrepTimeMins: prepTime,
			CookTimeMins: cookTime,
			RestTimeMins: restTime,
			Utensils:     utensils,
		})
	}
}

func findRecipeObject(raw any) map[string]any {
	switch v := raw.(type) {
	case map[string]any:
		if t, ok := v["@type"].(string); ok && t == "Recipe" {
			return v
		}
		// Search inside keys
		for _, val := range v {
			if res := findRecipeObject(val); res != nil {
				return res
			}
		}
	case []any:
		for _, val := range v {
			if res := findRecipeObject(val); res != nil {
				return res
			}
		}
	}
	return nil
}
