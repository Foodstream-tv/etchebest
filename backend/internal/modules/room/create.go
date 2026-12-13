package room

import (
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

// Limits of a new live. They leave room above what the web and mobile Studios let a user type: the description
// also carries the recipe, as JSON, after the text.
const (
	maxLiveNameLength        = 120
	maxLiveTitleLength       = 120
	maxLiveDescriptionLength = 30000
	maxLiveTags              = 10
	maxLiveTagLength         = 40
	maxLiveDurationMinutes   = 12 * 60
	// A date a little in the past is a clock that runs behind, or a form sent at the minute it named.
	scheduledAtPastTolerance = 5 * time.Minute
	maxScheduleAhead         = 366 * 24 * time.Hour
)

// Statuses a live can be created with. "ended" is the end of a live, never its start. "draft" is what the web
// Studio's "Save draft" sends: such a live is not listed, and does not count as the user's active live.
var creatableLiveStatuses = map[string]bool{"": true, "scheduled": true, "live": true, "draft": true}

// validateCreateRequest checks a new live before anything is written, and returns its scheduled date if any.
func validateCreateRequest(req *Request, now time.Time) (*time.Time, error) {
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		return nil, errors.New("room name is required")
	}
	if utf8.RuneCountInString(req.Name) > maxLiveNameLength {
		return nil, fmt.Errorf("room name is longer than %d characters", maxLiveNameLength)
	}
	if utf8.RuneCountInString(strings.TrimSpace(req.Title)) > maxLiveTitleLength {
		return nil, fmt.Errorf("title is longer than %d characters", maxLiveTitleLength)
	}
	if utf8.RuneCountInString(req.Description) > maxLiveDescriptionLength {
		return nil, fmt.Errorf("description is longer than %d characters", maxLiveDescriptionLength)
	}
	// Blank tags are dropped, so that they neither count towards the limit nor become the dish of the live.
	tags := make([]string, 0, len(req.Tags))
	for _, tag := range req.Tags {
		tag = strings.TrimSpace(tag)
		if tag == "" {
			continue
		}
		if utf8.RuneCountInString(tag) > maxLiveTagLength {
			return nil, fmt.Errorf("a tag is longer than %d characters", maxLiveTagLength)
		}
		tags = append(tags, tag)
	}
	if len(tags) > maxLiveTags {
		return nil, fmt.Errorf("a live has %d tags at most", maxLiveTags)
	}
	req.Tags = tags
	if req.DurationMinutes < 0 || req.DurationMinutes > maxLiveDurationMinutes {
		return nil, fmt.Errorf("duration must be between 0 and %d minutes", maxLiveDurationMinutes)
	}
	if !creatableLiveStatuses[req.Status] {
		return nil, errors.New("invalid status")
	}
	if !validThumbnailURL(req.ThumbnailURL) {
		return nil, errors.New("invalid thumbnail URL")
	}

	scheduledAt, err := parseScheduledAt(req.ScheduledAt)
	if err != nil {
		return nil, errors.New("invalid scheduledAt format")
	}
	if scheduledAt != nil {
		if scheduledAt.Before(now.Add(-scheduledAtPastTolerance)) {
			return nil, errors.New("scheduledAt is in the past")
		}
		if scheduledAt.After(now.Add(maxScheduleAhead)) {
			return nil, errors.New("scheduledAt is more than a year ahead")
		}
	}
	return scheduledAt, nil
}
