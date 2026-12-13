"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Clock,
  Image as ImageIcon,
  Radio,
  Video,
  FileText,
  Upload,
  X,
  ChevronDown,
  ChevronUp,
  Plus,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Check,
  ExternalLink,
  Pencil,
} from "lucide-react";
import { useAuth } from "@/lib/useAuth";
import { apiFetch } from "@/lib/api";
import { rateLimitedMessage } from "@/lib/rateLimit";
import { parseIngredient } from "@/lib/ingredient";
import type { LiveDTO } from "@/lib/lives";
import HomeFooter from "@/components/home/HomeFooter";
import Field from "@/components/studio/Field";
import Chip from "@/components/studio/Chip";
import NumberStepper from "@/components/studio/NumberStepper";
import FormProgress from "@/components/studio/FormProgress";
import { getUtensilEmoji, UTENSIL_PRESETS } from "@/lib/utensils";
import StudioPreviewCard from "@/components/studio/StudioPreviewCard";
import { useI18n } from "@/i18n/LanguageContext";

type Level = "Débutant" | "Intermédiaire" | "Avancé";
type Visibility = "Public" | "Non listé" | "Privé";

/** Utensil tiles shown before "show more" (the last slot is the + tile). */
const UTENSILS_VISIBLE = 10;

type CreateRoomRes = { roomId: string };
type UploadImageRes = { url: string };

// What /scrape/marmiton returns (every field may be missing on a page that is not a recipe).
type MarmitonRecipe = {
  error?: string;
  title?: string;
  description?: string;
  ingredients?: string[];
  steps?: string[];
  cook_time_mins?: number;
  prep_time_mins?: number;
  rest_time_mins?: number;
  utensils?: string[];
};

// A scheduled live starts within the coming year (the server refuses later dates).
const SCHEDULE_MAX_AHEAD_MS = 365 * 24 * 60 * 60 * 1000;

export default function StudioPage() {
  const { token, user, ready } = useAuth();
  const router = useRouter();
  const { t } = useI18n();

  // Stepper state: 1: Source & Infos (+ recipe times), 2: Recette & Étapes, 3: Média & Diffusion.
  // Tags are not asked here: they are optional and added later from the live room (see LiveDetailsCard).
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);

  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [level, setLevel] = useState<Level>("Débutant");

  const [date, setDate] = useState<string>(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  });

  const [time, setTime] = useState<string>(() => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const min = String(now.getMinutes()).padStart(2, "0");
    return `${hh}:${min}`;
  });

  const [duration, setDuration] = useState<number>(60);
  // Date/time pickers only appear once the streamer presses "Planifier le live".
  const [showSchedule, setShowSchedule] = useState(false);
  const [visibility] = useState<Visibility>("Public");
  const [imageUrl, setImageUrl] = useState<string>("");

  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState<string>("");

  const [latency] = useState<"Normale" | "Faible">("Normale");
  const [quality] = useState<"Auto (1080p)" | "720p" | "480p">(
    "Auto (1080p)"
  );
  // Keep a replay once the live is over. Off: the recording is deleted at the end and co-streamers
  // have no recording to agree to.
  const [replays, setReplays] = useState<boolean>(true);
  const [chatActive] = useState(true);
  const [slowMode] = useState(false);
  const [subsOnly] = useState(false);

  const [status, setStatus] = useState<"idle" | "creating" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [endingLive, setEndingLive] = useState(false);


  // Custom Recipe states
  const [ingredients, setIngredients] = useState<{ name: string; qty: string }[]>([]);
  const [newIngName, setNewIngName] = useState("");
  const [newIngQty, setNewIngQty] = useState("");

  const [cookingTimer, setCookingTimer] = useState<number>(0);

  const [platingSteps, setPlatingSteps] = useState<string[]>([]);
  const [newPlatingStep, setNewPlatingStep] = useState("");

  const [prepSteps, setPrepSteps] = useState<string[]>([]);
  const [newPrepStep, setNewPrepStep] = useState("");
  const [editingPrepStepIdx, setEditingPrepStepIdx] = useState<number | null>(null);
  const [editingPrepStepText, setEditingPrepStepText] = useState("");

  const startEditPrepStep = (idx: number) => {
    setEditingPrepStepIdx(idx);
    setEditingPrepStepText(prepSteps[idx]);
  };

  const saveEditPrepStep = () => {
    if (editingPrepStepIdx === null) return;
    const trimmed = editingPrepStepText.trim();
    if (trimmed) {
      setPrepSteps((prev) => {
        const next = [...prev];
        next[editingPrepStepIdx] = trimmed;
        return next;
      });
    }
    setEditingPrepStepIdx(null);
    setEditingPrepStepText("");
  };

  const cancelEditPrepStep = () => {
    setEditingPrepStepIdx(null);
    setEditingPrepStepText("");
  };

  const [prepTime, setPrepTime] = useState<number>(0);
  const [restTime, setRestTime] = useState<number>(0);

  const [utensils, setUtensils] = useState<string[]>([]);
  const [newUtensil, setNewUtensil] = useState("");
  const [showAllUtensils, setShowAllUtensils] = useState(false);

  const [marmitonUrl, setMarmitonUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [importSuccess, setImportSuccess] = useState("");

  const addPrepStep = () => {
    const text = newPrepStep.trim();
    if (!text) return;
    setPrepSteps((prev) => [...prev, text]);
    setNewPrepStep("");
  };

  const removePrepStep = (index: number) => {
    setPrepSteps((prev) => prev.filter((_, i) => i !== index));
  };

  const addUtensil = () => {
    const cleaned = newUtensil.trim();
    if (!cleaned) return;
    if (!utensils.includes(cleaned)) {
      setUtensils((prev) => [...prev, cleaned]);
    }
    setNewUtensil("");
  };

  const togglePresetUtensil = (label: string) => {
    setUtensils((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const removeUtensil = (index: number) => {
    setUtensils((prev) => prev.filter((_, i) => i !== index));
  };

  const importMarmitonRecipe = async () => {
    const url = marmitonUrl.trim();
    if (!url) return;
    setImporting(true);
    setImportError("");
    setImportSuccess("");

    try {
      const response = await apiFetch<MarmitonRecipe>(`/scrape/marmiton?url=${encodeURIComponent(url)}`, {
        token: token ?? undefined,
      });

      if (response.error) {
        throw new Error(response.error);
      }

      // A Marmiton page that is not a recipe (article, home page…) only yields a title: do not report
      // a successful import, and do not overwrite what was typed.
      const hasIngredients = Array.isArray(response.ingredients) && response.ingredients.length > 0;
      const hasSteps = Array.isArray(response.steps) && response.steps.length > 0;
      if (!hasIngredients && !hasSteps) {
        throw new Error(t("studio.marmiton.noRecipe"));
      }

      // Populate basic info
      if (response.title) setTitle(response.title);
      if (response.description) {
        setDesc(response.description.slice(0, 500));
      }

      // Populate ingredients
      if (response.ingredients && Array.isArray(response.ingredients)) {
        const parsedIngs = response.ingredients.map((raw) => parseIngredient(raw));
        setIngredients(parsedIngs);
      }

      // Populate prep steps
      if (response.steps && Array.isArray(response.steps)) {
        setPrepSteps(response.steps);
      }

      // Populate cooking time / timer
      if (response.cook_time_mins) {
        setCookingTimer(response.cook_time_mins);
      }

      // Populate prep time
      if (response.prep_time_mins) {
        setPrepTime(response.prep_time_mins);
      }

      // Populate rest time
      if (response.rest_time_mins) {
        setRestTime(response.rest_time_mins);
      }

      // Populate utensils
      if (response.utensils && Array.isArray(response.utensils)) {
        setUtensils(response.utensils);
      }

      // Save source URL for attribution / citation right
      setSourceUrl(url);
      setSourceName("Marmiton");
      setMarmitonUrl("");
      setImportSuccess(t("studio.marmiton.success"));
    } catch (e) {
      console.error(e);
      setImportError((e instanceof Error && e.message) || t("studio.marmiton.errorGeneric"));
    } finally {
      setImporting(false);
    }
  };

  const addIngredient = () => {
    const name = newIngName.trim();
    const qty = newIngQty.trim();
    if (!name) return;
    setIngredients((prev) => [...prev, { name, qty: qty || "Au goût" }]);
    setNewIngName("");
    setNewIngQty("");
  };

  const removeIngredient = (index: number) => {
    setIngredients((prev) => prev.filter((_, i) => i !== index));
  };

  const addPlatingStep = () => {
    const text = newPlatingStep.trim();
    if (!text) return;
    setPlatingSteps((prev) => [...prev, text]);
    setNewPlatingStep("");
  };

  const removePlatingStep = (index: number) => {
    setPlatingSteps((prev) => prev.filter((_, i) => i !== index));
  };

  useEffect(() => {
    if (!ready) return;
    if (!token || !user) router.replace("/signin");
  }, [ready, token, user, router]);

  // The preview URL is created with the file (selectThumbnail) and released when it is replaced.
  useEffect(() => {
    if (!thumbnailPreview) return;
    return () => {
      URL.revokeObjectURL(thumbnailPreview);
    };
  }, [thumbnailPreview]);

  const previewTitle = title.trim() || "Ramen Tonkotsu en 30 minutes";

  const previewTags = useMemo(
    () => [level],
    [level]
  );

  const isSafeThumbnailPreviewUrl = (value: string): boolean => {
    if (typeof value !== "string" || !value.trim()) return false;
    try {
      const parsed = new URL(value.trim());
      if (parsed.protocol !== "blob:") return false;
      // Object URLs created for a local file retain this page's origin. Reject
      // opaque (`blob:null`) and cross-origin blob URLs rather than passing an
      // untrusted value to the DOM image source.
      return parsed.origin === window.location.origin;
    } catch {
      return false;
    }
  };

  const isSafeRemoteImageUrl = (value: string): boolean => {
    if (typeof value !== "string" || !value.trim()) return false;
    try {
      const parsed = new URL(value.trim());
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  };

  const safeThumbnailPreview = isSafeThumbnailPreviewUrl(thumbnailPreview)
    ? thumbnailPreview
    : "";

  const safeImage = safeThumbnailPreview
    ? safeThumbnailPreview
    : isSafeRemoteImageUrl(imageUrl)
      ? imageUrl.trim()
      : "";

  const completionChecks = [
    title.trim().length > 0,
    desc.trim().length > 0,
    Boolean(thumbnailFile) || imageUrl.trim().length > 0,
    ingredients.length > 0,
    prepSteps.length > 0,
    utensils.length > 0,
    cookingTimer > 0,
  ];
  const completionPercent = Math.round(
    (completionChecks.filter(Boolean).length / completionChecks.length) * 100
  );

  const canCreate = title.trim().length > 0;
  const canSchedule = canCreate && !!date && !!time;

  const buildScheduledAt = (): string | null => {
    if (!date || !time) return null;

    const dt = new Date(`${date}T${time}:00`);
    if (Number.isNaN(dt.getTime())) return null;

    return dt.toISOString();
  };

  const openSchedule = () => {
    // Suggest "in one hour, rounded up to 5 minutes" instead of the (already past) current time.
    const next = new Date(Date.now() + 60 * 60 * 1000);
    next.setMinutes(Math.ceil(next.getMinutes() / 5) * 5, 0, 0);

    const yyyy = next.getFullYear();
    const mm = String(next.getMonth() + 1).padStart(2, "0");
    const dd = String(next.getDate()).padStart(2, "0");
    const hh = String(next.getHours()).padStart(2, "0");
    const min = String(next.getMinutes()).padStart(2, "0");

    setDate(`${yyyy}-${mm}-${dd}`);
    setTime(`${hh}:${min}`);
    setShowSchedule(true);
  };

  const appendDescriptionHint = (hint: string) => {
    setDesc((prev) => {
      if (prev.includes(hint)) return prev;
      const addition = prev.trim() ? `\n• ${hint}` : `• ${hint}`;
      if (prev.length + addition.length > 500) {
        return prev;
      }
      return `${prev}${addition}`;
    });
  };

  const selectThumbnail = (file: File | null) => {
    setThumbnailFile(file);
    setThumbnailPreview(file ? URL.createObjectURL(file) : "");
  };

  const removeSelectedFile = () => {
    selectThumbnail(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;

    if (!file) {
      selectThumbnail(null);
      return;
    }

    if (!file.type.startsWith("image/")) {
      setError("Le fichier sélectionné doit être une image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("L’image ne doit pas dépasser 5 Mo.");
      return;
    }

    setError(null);
    selectThumbnail(file);
    setImageUrl("");
  };

  const uploadThumbnail = async (file: File): Promise<string> => {
    if (!token) throw new Error("Missing token");

    const formData = new FormData();
    formData.append("file", file);

    const data = await apiFetch<UploadImageRes>("/uploads/image", {
      method: "POST",
      body: formData,
      token,
    });

    if (!data?.url) {
      throw new Error("Aucune URL retournée après l’upload de l’image.");
    }

    return data.url;
  };

  const buildPayload = async (mode: "draft" | "scheduled" | "live") => {
    const scheduledAt = buildScheduledAt();
    const roomName = title.trim() || `Live ${new Date().toISOString()}`;

    let finalThumbnailUrl: string | null = imageUrl?.trim() || null;

    if (thumbnailFile) {
      finalThumbnailUrl = await uploadThumbnail(thumbnailFile);
    }

    let finalDescription = desc.trim();
    if (
      ingredients.length > 0 ||
      prepSteps.length > 0 ||
      cookingTimer > 0 ||
      platingSteps.length > 0 ||
      utensils.length > 0 ||
      prepTime > 0 ||
      restTime > 0
    ) {
      const recipeData = {
        ingredients,
        prepSteps,
        cookingTimer: cookingTimer * 60, // minutes to seconds
        platingSteps,
        utensils,
        prepTimeMins: prepTime,
        restTimeMins: restTime,
        sourceUrl: sourceUrl.trim() || undefined,
        sourceName: sourceName.trim() || (sourceUrl.trim() ? "Source originale" : undefined),
      };
      finalDescription = `${finalDescription}\n\n---FOODSTREAM_RECIPE---\n${JSON.stringify(
        recipeData
      )}`;
    }

    return {
      name: roomName,
      title: roomName,
      description: finalDescription,
      tags: [],
      level,
      durationMinutes: duration,
      visibility,
      thumbnailUrl: finalThumbnailUrl,
      chatActive,
      slowMode,
      subsOnly,
      recordReplay: replays,
      latencyMode: latency === "Faible" ? "low" : "normal",
      qualityPreset: quality,
      status: mode,
      scheduledAt: mode === "scheduled" ? scheduledAt : null,
    };
  };

  const createRoom = async (mode: "draft" | "scheduled" | "live") => {
    if (!token) throw new Error("Missing token");

    // Checked before buildPayload, which uploads the thumbnail. The server takes a date up to a year ahead.
    if (mode === "scheduled") {
      const scheduledAt = buildScheduledAt();
      if (!scheduledAt) throw new Error(t("studio.broadcast.scheduleMissing"));
      const startsIn = new Date(scheduledAt).getTime() - Date.now();
      if (startsIn <= 60_000 || startsIn > SCHEDULE_MAX_AHEAD_MS) {
        throw new Error(t("studio.broadcast.scheduleOutOfRange"));
      }
    }

    const payload = await buildPayload(mode);

    const res = await apiFetch<CreateRoomRes>("/rooms", {
      method: "POST",
      body: JSON.stringify(payload),
      token,
    });

    return res.roomId;
  };

  // A refusal for the upload or room-creation limit says how long to wait; anything else shows its own message.
  const submitErrorMessage = (e: unknown): string =>
    rateLimitedMessage(e, t) ?? ((e instanceof Error && e.message) || "Erreur");

  const onSaveDraft = async () => {
    try {
      setError(null);
      setStatus("creating");
      await createRoom("draft");
      setStatus("idle");
    } catch (e) {
      setStatus("error");
      setError(submitErrorMessage(e));
    }
  };

  const onSchedule = async () => {
    try {
      setError(null);
      setStatus("creating");
      const id = await createRoom("scheduled");
      setStatus("idle");
      router.push(`/broadcast/${encodeURIComponent(id)}?mode=host`);
    } catch (e) {
      setStatus("error");
      setError(submitErrorMessage(e));
    }
  };

  const onGoLiveNow = async () => {
    if (status !== "idle") return;

    try {
      setError(null);
      setStatus("creating");

      const id = await createRoom("live");

      setStatus("idle");
      router.push(`/broadcast/${encodeURIComponent(id)}?mode=host`);
    } catch (e) {
      setStatus("error");
      setError(submitErrorMessage(e));
    }
  };

  const onForceEndLive = async () => {
    if (!token || !user) return;

    try {
      setEndingLive(true);
      setError(null);

      const res = await apiFetch<{ lives: LiveDTO[] }>("/lives", { token });
      const myLive = res.lives?.find((live) => live.user?.id === user.id);

      if (!myLive) {
        throw new Error("Aucun live actif ou planifié trouvé pour votre compte.");
      }

      await apiFetch(`/rooms/${encodeURIComponent(myLive.room_id)}/disconnect`, {
        method: "POST",
        token,
      });

      setError(null);
      setStatus("idle");
    } catch (e) {
      setError((e instanceof Error && e.message) || "Impossible de couper le live en cours.");
    } finally {
      setEndingLive(false);
    }
  };

  if (!ready) {
    return (
      <div className="min-h-screen">
        <div
          role="status"
          aria-live="polite"
          className="mx-auto w-full max-w-7xl py-10 md:px-6"
        >
          {t("common.loading")}
        </div>
      </div>
    );
  }

  if (!token || !user) return null;

  return (
    <div className="min-h-screen">
      <div className="mx-auto w-full max-w-7xl py-2 md:px-6 md:py-10">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* Main Form Column */}
          <section className="rounded-[32px] border border-black/8 bg-white/72 p-4 sm:p-5 text-gray-900 shadow-[0_20px_60px_rgba(0,0,0,0.05)] backdrop-blur-md md:p-7 dark:border-white/10 dark:bg-[#1f1712]/60 dark:text-gray-100 dark:shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
            {/* Header */}
            <div className="mb-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-2xl bg-orange-500 shadow-sm">
                  <Radio aria-hidden="true" className="h-5 w-5 text-[#1a0f05]" />
                </div>

                <h1 className="font-display text-2xl font-semibold tracking-tight">
                  {t("studio.info.title")}
                </h1>
              </div>
            </div>

            {/* Stepper Navigation */}
            <div className="mb-4">
              <FormProgress percent={completionPercent} />
            </div>

            <nav
              aria-label={t("studio.steps.step1")}
              className="mb-8 overflow-hidden rounded-2xl border border-black/8 bg-white/80 p-1.5 dark:border-white/10 dark:bg-white/[0.03]"
            >
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { step: 1 as const, label: t("studio.wizard.info") },
                  { step: 2 as const, label: t("studio.wizard.recipe") },
                  { step: 3 as const, label: t("studio.wizard.media") },
                ].map((item) => {
                  const isCurrent = activeStep === item.step;
                  const isDone = activeStep > item.step;

                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setActiveStep(item.step)}
                      className={`flex flex-col items-center justify-center sm:items-start rounded-xl px-1.5 py-2 sm:px-3 sm:py-2.5 max-md:min-h-11 text-center sm:text-left transition ${
                        isCurrent
                          ? "bg-orange-500 text-[#1a0f05] shadow-sm"
                          : isDone
                          ? "bg-orange-500/10 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300 hover:bg-orange-500/15"
                          : "text-gray-500 hover:bg-black/[0.03] dark:text-white/50 dark:hover:bg-white/5"
                      }`}
                    >
                      {/* On a phone the number sits above the label, which wraps rather than being cut. */}
                      <div className="flex w-full flex-col items-center gap-1 sm:flex-row sm:gap-1.5">
                        {isDone ? (
                          <Check className="h-4 w-4 shrink-0" />
                        ) : (
                          <span
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold ${
                              isCurrent
                                ? "bg-white text-orange-600"
                                : "bg-black/10 dark:bg-white/10"
                            }`}
                          >
                            {item.step}
                          </span>
                        )}
                        <span className="text-xs font-bold leading-tight break-words hyphens-auto sm:truncate sm:text-sm">
                          {item.label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* STEP 1: Source & Informations de base */}
            {activeStep === 1 && (
              <div key="step-1" className="fs-rise space-y-6">
                {/* Marmiton Import Option - PROMINENT AT TOP */}
                <div className="rounded-[28px] border-2 border-dashed border-orange-500/35 bg-gradient-to-br from-orange-500/[0.06] to-transparent p-3.5 sm:p-5 dark:border-orange-500/30 dark:from-orange-500/[0.08]">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="grid h-8 w-8 place-items-center rounded-xl bg-orange-500 text-[#1a0f05] shadow-sm">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <h2 className="text-base font-bold text-gray-900 dark:text-white">
                        {t("studio.marmiton.title")}
                      </h2>
                    </div>
                  </div>

                  <p className="mb-4 text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                    {t("studio.marmiton.subtitle")}
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      aria-label={t("studio.marmiton.title")}
                      value={marmitonUrl}
                      onChange={(e) => setMarmitonUrl(e.target.value)}
                      placeholder={t("studio.marmiton.placeholder")}
                      className="min-w-0 flex-1 rounded-xl border border-black/8 bg-white px-3.5 py-2.5 max-md:min-h-11 text-sm outline-none placeholder:text-gray-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-300/30 dark:border-white/10 dark:bg-[#1f1712]/80 dark:text-white dark:placeholder:text-white/35"
                    />
                    <button
                      type="button"
                      onClick={importMarmitonRecipe}
                      disabled={importing || !marmitonUrl.trim()}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-[#1a0f05] transition hover:bg-orange-400 disabled:opacity-50 shrink-0"
                    >
                      {importing ? (
                        <>
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                          {t("studio.marmiton.importing")}
                        </>
                      ) : (
                        t("studio.marmiton.btn")
                      )}
                    </button>
                  </div>

                  {importError && (
                    <p className="mt-2.5 text-xs font-semibold text-red-500 dark:text-red-400">
                      {importError}
                    </p>
                  )}

                  {importSuccess && (
                    <div className="mt-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <Check className="h-4 w-4" />
                        <span>{importSuccess}</span>
                      </div>
                      <p className="rounded-xl border border-orange-500/15 bg-white/70 p-2.5 text-xs text-gray-600 dark:border-white/10 dark:bg-white/5 dark:text-gray-300">
                        📸 {t("studio.marmiton.imageTip")}
                      </p>
                    </div>
                  )}

                  <p className="mt-3 text-[0.6875rem] leading-relaxed text-gray-400 dark:text-gray-500">
                    ℹ️ {t("studio.marmiton.disclaimer")}
                  </p>
                </div>

                {/* Recipe Source Citation (optional or prefilled) */}
                <Field label={t("studio.source.label")}>
                  <div className="rounded-2xl border border-black/8 bg-white/80 p-3 dark:border-white/10 dark:bg-white/[0.04]">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs text-gray-500 dark:text-white/45">
                        {t("studio.source.citationNotice")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ExternalLink className="h-4 w-4 text-gray-400 shrink-0" />
                      <input
                        aria-label={t("studio.source.label")}
                        value={sourceUrl}
                        onChange={(e) => {
                          const value = e.target.value;
                          setSourceUrl(value);

                          try {
                            const host = new URL(value).hostname.toLowerCase();
                            if (
                              host === "marmiton.org" ||
                              host.endsWith(".marmiton.org")
                            ) {
                              setSourceName("Marmiton");
                            } else {
                              setSourceName("");
                            }
                          } catch {
                            setSourceName("");
                          }
                        }}
                        placeholder={t("studio.source.placeholder")}
                        className="w-full bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-white dark:placeholder:text-white/35"
                      />
                      {sourceUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setSourceUrl("");
                            setSourceName("");
                          }}
                          className="text-gray-400 hover:text-gray-600 dark:hover:text-white"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </Field>

                {/* Title */}
                <Field label={t("studio.info.liveTitle")}>
                  <div className="rounded-2xl border border-black/8 bg-white/80 p-3 dark:border-white/10 dark:bg-white/[0.04]">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs text-gray-500 dark:text-white/45">
                        {t("studio.info.liveTitle")}
                      </span>
                      <span className="text-xs font-semibold text-gray-400 dark:text-white/35">
                        {title.length}/100
                      </span>
                    </div>
                    <input
                      aria-label={t("studio.info.liveTitle")}
                      className="w-full rounded-xl border border-black/8 bg-white px-4 py-3 text-base font-semibold text-gray-900 outline-none placeholder:text-gray-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-300/30 md:text-lg dark:border-white/10 dark:bg-[#1f1712]/80 dark:text-white dark:placeholder:text-white/35 dark:focus:border-orange-400 dark:focus:ring-orange-500/20"
                      placeholder={t("studio.info.liveTitlePlaceholder")}
                      value={title}
                      maxLength={100}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>
                </Field>

                {/* Level */}
                <div>
                  <Field label={t("studio.info.level")}>
                    <div className="rounded-2xl border border-black/8 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.04] space-y-3">
                      <p className="text-xs text-gray-500 dark:text-white/45">
                        {t("studio.info.level")}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {(["Débutant", "Intermédiaire", "Avancé"] as Level[]).map(
                          (item) => (
                            <Chip
                              key={item}
                              active={level === item}
                              onClick={() => setLevel(item)}
                              label={
                                item === "Débutant"
                                  ? t("studio.info.levelBeginner")
                                  : item === "Intermédiaire"
                                  ? t("studio.info.levelIntermediate")
                                  : t("studio.info.levelAdvanced")
                              }
                            />
                          )
                        )}
                      </div>
                    </div>
                  </Field>
                </div>

                {/* Recipe times: prep, rest and cooking timer */}
                <div className="grid grid-cols-1 gap-5">
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <Field label={t("studio.recipe.prepTime")}>
                    <div className="rounded-2xl border border-black/8 bg-white/80 p-3 sm:p-4 dark:border-white/10 dark:bg-[#1f1712]/60 flex items-center justify-center">
                      <NumberStepper
                      value={prepTime}
                      onChange={setPrepTime}
                      min={0}
                      step={5}
                      ariaLabel={t("studio.recipe.prepTime")}
                      emptyWhenZero
                    />
                    </div>
                  </Field>

                  <Field label={t("studio.recipe.restTime")}>
                    <div className="rounded-2xl border border-black/8 bg-white/80 p-3 sm:p-4 dark:border-white/10 dark:bg-[#1f1712]/60 flex items-center justify-center">
                      <NumberStepper
                      value={restTime}
                      onChange={setRestTime}
                      min={0}
                      step={5}
                      ariaLabel={t("studio.recipe.restTime")}
                      emptyWhenZero
                    />
                    </div>
                  </Field>
                </div>

                <Field label={t("studio.recipe.cookTime")}>
                  <div className="rounded-2xl border border-black/8 bg-white/80 p-3 sm:p-4 dark:border-white/10 dark:bg-[#1f1712]/60 flex items-center justify-center">
                    <NumberStepper
                      value={cookingTimer}
                      onChange={setCookingTimer}
                      min={0}
                      max={180}
                      step={5}
                      ariaLabel={t("studio.recipe.cookTime")}
                      emptyWhenZero
                    />
                  </div>
                </Field>

                </div>

                {/* Step 1 Navigation */}
                <div className="flex justify-end pt-4 border-t border-black/5 dark:border-white/5">
                  <button
                    type="button"
                    onClick={() => setActiveStep(2)}
                    className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-6 py-3 text-sm font-semibold text-[#1a0f05] shadow-sm transition hover:bg-orange-400"
                  >
                    <span>{t("studio.steps.next")}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Recette & Description */}
            {activeStep === 2 && (
              <div key="step-2" className="fs-rise space-y-6">
                {/* Description with strict 500 limit */}
                <Field label={t("studio.info.desc")}>
                  <div className="rounded-2xl border border-black/8 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.04]">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-white/75">
                        <FileText aria-hidden="true" className="h-4 w-4" />
                        <span>{t("studio.info.desc")}</span>
                      </div>

                      <span
                        className={`shrink-0 text-xs font-semibold ${
                          desc.length >= 500
                            ? "text-red-500 font-bold"
                            : desc.length >= 450
                            ? "text-orange-500"
                            : "text-gray-400 dark:text-white/35"
                        }`}
                      >
                        {desc.length}/500
                      </span>
                    </div>

                    <textarea
                      aria-label={t("studio.info.desc")}
                      className="w-full min-h-[160px] resize-y rounded-xl border border-black/8 bg-white px-4 py-3 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-300/30 dark:border-white/10 dark:bg-[#1f1712]/80 dark:text-white dark:placeholder:text-white/35 dark:focus:border-orange-400 dark:focus:ring-orange-500/20"
                      placeholder={t("studio.info.descPlaceholder")}
                      value={desc}
                      maxLength={500}
                      onChange={(e) => setDesc(e.target.value.slice(0, 500))}
                    />

                    {/* Quick Hint buttons strictly respecting the 500 char limit */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-gray-500 dark:text-white/45 mr-1">
                        {t("studio.info.quickTags")}
                      </span>
                      {[
                        "Recette maison",
                        "Pas à pas",
                        "Débutant friendly",
                        "Matériel simple",
                      ].map((hint) => {
                        const isAlreadyIncluded = desc.includes(hint);
                        const additionLen = desc.trim() ? hint.length + 3 : hint.length + 2;
                        const wouldOverflow = desc.length + additionLen > 500;
                        const isDisabled = isAlreadyIncluded || wouldOverflow;

                        return (
                          <button
                            key={hint}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => appendDescriptionHint(hint)}
                            className={`rounded-full px-3 py-1.5 max-md:min-h-11 text-xs font-medium ring-1 transition ${
                              isDisabled
                                ? "cursor-not-allowed opacity-40 bg-gray-100 text-gray-400 ring-gray-200 dark:bg-white/5 dark:text-white/30 dark:ring-white/5"
                                : "bg-white text-gray-700 ring-black/5 hover:bg-gray-100 dark:bg-white/5 dark:text-white/75 dark:ring-white/10 dark:hover:bg-white/10"
                            }`}
                            title={
                              isAlreadyIncluded
                                ? "Déjà inclus"
                                : wouldOverflow
                                ? "500 chars max"
                                : `+ ${hint}`
                            }
                          >
                            + {hint}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Field>

                {/* Recipe Details Card */}
                <div className="rounded-[28px] border border-orange-500/25 bg-orange-500/[0.02] p-3.5 sm:p-5 dark:border-orange-500/20 space-y-5">
                  <div className="flex items-center gap-2">
                    <Plus className="h-5 w-5 text-orange-500" />
                    <h3 className="text-base font-bold text-gray-900 dark:text-white">
                      {t("studio.recipe.title")}
                    </h3>
                  </div>

                  {/* Ingredients Section */}
                  <Field label={t("studio.recipe.ingredients")}>
                    <div className="rounded-2xl border border-black/8 bg-white/80 p-3 sm:p-4 dark:border-white/10 dark:bg-[#1f1712]/60">
                      {/* On a phone the name has the whole line; the quantity and the add button share the next. */}
                      <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                        <input
                          aria-label={t("studio.recipe.ingredients")}
                          value={newIngName}
                          onChange={(e) => setNewIngName(e.target.value)}
                          placeholder={t("studio.recipe.ingNamePlaceholder")}
                          className="min-w-0 basis-full rounded-xl border border-black/8 bg-white px-3 py-2 max-md:min-h-11 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-300/30 sm:basis-auto sm:flex-1 dark:border-white/10 dark:bg-[#1f1712]/80 dark:text-white"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addIngredient();
                            }
                          }}
                        />
                        <input
                          aria-label={t("studio.recipe.ingQtyPlaceholder")}
                          value={newIngQty}
                          onChange={(e) => setNewIngQty(e.target.value)}
                          placeholder={t("studio.recipe.ingQtyPlaceholder")}
                          className="min-w-0 flex-1 rounded-xl border border-black/8 bg-white px-3 py-2 max-md:min-h-11 text-sm sm:w-28 sm:flex-none outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-300/30 dark:border-white/10 dark:bg-[#1f1712]/80 dark:text-white"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addIngredient();
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={addIngredient}
                          className="inline-flex h-9 w-9 max-md:h-11 max-md:w-11 items-center justify-center rounded-xl bg-orange-500 text-[#1a0f05] transition hover:bg-orange-400 shrink-0"
                          title={t("studio.recipe.addIngredient")}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      {ingredients.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {ingredients.map((ing, idx) => (
                            <div
                              key={idx}
                              className="fs-pop flex items-center gap-1.5 rounded-full bg-orange-500/10 px-3 py-1.5 text-xs font-semibold text-orange-600 dark:bg-orange-500/20 dark:text-orange-400"
                            >
                              <span>
                                {ing.name} ({ing.qty})
                              </span>
                              <button
                                type="button"
                                onClick={() => removeIngredient(idx)}
                                className="rounded-full hover:bg-orange-500/25 p-0.5 text-orange-500"
                                title={t("common.delete")}
                                aria-label={t("common.delete")}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </Field>

                  {/* Preparation Steps Section */}
                  <Field label={t("studio.recipe.steps")}>
                    <div className="rounded-2xl border border-black/8 bg-white/80 p-3 sm:p-4 dark:border-white/10 dark:bg-[#1f1712]/60">
                      {prepSteps.length > 0 && (
                        <div className="mb-3 flex items-center gap-2 rounded-xl bg-orange-500/[0.07] px-3 py-2 text-xs text-orange-700 dark:bg-orange-500/10 dark:text-orange-300">
                          <span>💡</span>
                          <span className="leading-relaxed">
                            {t("studio.recipe.stepsDraftTip")}
                          </span>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <input
                          aria-label={t("studio.recipe.steps")}
                          value={newPrepStep}
                          onChange={(e) => setNewPrepStep(e.target.value)}
                          placeholder={t("studio.recipe.stepPlaceholder")}
                          className="min-w-0 flex-1 rounded-xl border border-black/8 bg-white px-3 py-2 max-md:min-h-11 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-300/30 dark:border-white/10 dark:bg-[#1f1712]/80 dark:text-white"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addPrepStep();
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={addPrepStep}
                          className="inline-flex h-9 w-9 max-md:h-11 max-md:w-11 items-center justify-center rounded-xl bg-orange-500 text-[#1a0f05] transition hover:bg-orange-400 shrink-0"
                          title={t("studio.recipe.addStep")}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      {prepSteps.length > 0 && (
                        <ol className="mt-3 space-y-2">
                          {prepSteps.map((step, idx) => (
                            <li
                              key={idx}
                              className="fs-rise rounded-xl bg-black/[0.02] p-2.5 text-xs text-gray-700 dark:bg-white/5 dark:text-gray-200"
                            >
                              {editingPrepStepIdx === idx ? (
                                <div className="space-y-2">
                                  <textarea
                                    value={editingPrepStepText}
                                    onChange={(e) => setEditingPrepStepText(e.target.value)}
                                    rows={2}
                                    className="w-full rounded-lg border border-orange-400/40 bg-white p-2 text-xs text-gray-900 outline-none focus:border-orange-500 dark:bg-[#1f1712] dark:text-white"
                                  />
                                  <div className="flex justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={cancelEditPrepStep}
                                      className="rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium text-gray-500 hover:bg-black/5 dark:hover:bg-white/10"
                                    >
                                      {t("studio.recipe.cancelEdit")}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={saveEditPrepStep}
                                      className="rounded-lg bg-orange-500 px-3 py-1 text-[0.6875rem] font-semibold text-[#1a0f05] hover:bg-orange-400"
                                    >
                                      {t("studio.recipe.saveStep")}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-3">
                                  <span className="font-medium leading-relaxed">
                                    <strong className="text-orange-500 mr-1">{idx + 1}.</strong> {step}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => startEditPrepStep(idx)}
                                      className="text-gray-400 hover:text-orange-500 dark:hover:text-orange-400 p-1"
                                      title={t("studio.recipe.editStep")}
                                      aria-label={t("studio.recipe.editStep")}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => removePrepStep(idx)}
                                      className="text-gray-400 hover:text-red-500 dark:hover:text-red-400 p-1"
                                      title={t("common.delete")}
                                      aria-label={t("common.delete")}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  </Field>

                  {/* Utensils Section */}
                  <Field label={t("studio.recipe.utensils")}>
                    <div className="rounded-2xl border border-black/8 bg-white/80 p-3 sm:p-4 dark:border-white/10 dark:bg-[#1f1712]/60">
                      <div className="flex gap-2">
                        <div className="fs-field flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-black/8 bg-white px-3 focus-within:border-orange-400 dark:border-white/10 dark:bg-[#1f1712]/80">
                          {/* pictogram of what is being typed; remounts (and pops) when it changes */}
                          <span
                            key={newUtensil.trim() ? getUtensilEmoji(newUtensil) : "idle"}
                            aria-hidden="true"
                            className="fs-pop text-xl leading-none"
                          >
                            {newUtensil.trim() ? getUtensilEmoji(newUtensil) : "🍽️"}
                          </span>

                          <input
                            aria-label={t("studio.recipe.utensils")}
                            value={newUtensil}
                            onChange={(e) => setNewUtensil(e.target.value)}
                            placeholder={t("studio.recipe.utensilPlaceholder")}
                            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none placeholder:text-gray-400 dark:text-white"
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addUtensil();
                              }
                            }}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={addUtensil}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-orange-500 text-[#1a0f05] transition hover:bg-orange-400 active:scale-90 shrink-0"
                          title={t("studio.recipe.addUtensil")}
                          aria-label={t("studio.recipe.addUtensil")}
                        >
                          <Plus className="h-5 w-5" />
                        </button>
                      </div>

                      <div className="mt-3">
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                          {t("studio.recipe.utensilQuickAdd")}
                        </p>

                        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
                          {(showAllUtensils
                            ? UTENSIL_PRESETS
                            : UTENSIL_PRESETS.slice(0, UTENSILS_VISIBLE - 1)
                          ).map((preset) => {
                            const label = t(preset.labelKey);
                            const selected = utensils.includes(label);

                            return (
                              <button
                                key={preset.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => togglePresetUtensil(label)}
                                className={`relative flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-2 p-2 text-center transition active:scale-95 ${
                                  selected
                                    ? "border-orange-500 bg-orange-50 text-orange-800 shadow-sm dark:border-orange-400 dark:bg-orange-500/15 dark:text-orange-200"
                                    : "border-black/8 bg-white text-gray-700 hover:border-orange-300 hover:bg-orange-50/60 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:border-orange-400/50"
                                }`}
                              >
                                <span aria-hidden="true" className="text-4xl leading-none">
                                  {preset.emoji}
                                </span>
                                <span className="text-xs font-semibold leading-tight">{label}</span>
                                {selected ? (
                                  <span
                                    aria-hidden="true"
                                    className="fs-pop absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-orange-500 text-[#1a0f05]"
                                  >
                                    <Check className="h-3 w-3" />
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => setShowAllUtensils((value) => !value)}
                            aria-expanded={showAllUtensils}
                            aria-label={
                              showAllUtensils
                                ? t("utensils.showLess")
                                : t("utensils.showMore", { count: UTENSIL_PRESETS.length - (UTENSILS_VISIBLE - 1) })
                            }
                            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-gray-300 text-gray-600 transition hover:border-orange-400 hover:text-orange-700 active:scale-95 dark:border-white/20 dark:text-gray-300 dark:hover:border-orange-400"
                          >
                            {showAllUtensils ? (
                              <>
                                <ChevronUp aria-hidden="true" className="h-7 w-7" />
                                <span className="text-xs font-semibold">{t("utensils.lessLabel")}</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown aria-hidden="true" className="h-7 w-7" />
                                <span className="text-xs font-semibold">{t("utensils.moreLabel")}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {utensils.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-black/5 pt-3 dark:border-white/10">
                          {utensils.map((ut, idx) => (
                            <div
                              key={`${ut}-${idx}`}
                              className="fs-pop flex items-center gap-1.5 rounded-full bg-gray-200 dark:bg-white/10 px-3 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200"
                            >
                              <span aria-hidden="true">{getUtensilEmoji(ut)}</span>
                              <span>{ut}</span>
                              <button
                                type="button"
                                onClick={() => removeUtensil(idx)}
                                className="rounded-full hover:bg-black/10 dark:hover:bg-white/20 p-0.5"
                                title={t("common.delete")}
                                aria-label={t("common.delete")}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </Field>

                  {/* Plating Steps Section */}
                  <Field label={t("studio.recipe.plating")}>
                    <div className="rounded-2xl border border-black/8 bg-white/80 p-3 sm:p-4 dark:border-white/10 dark:bg-[#1f1712]/60">
                      <div className="flex gap-2">
                        <input
                          aria-label={t("studio.recipe.plating")}
                          value={newPlatingStep}
                          onChange={(e) => setNewPlatingStep(e.target.value)}
                          placeholder={t("studio.recipe.platingPlaceholder")}
                          className="min-w-0 flex-1 rounded-xl border border-black/8 bg-white px-3 py-2 max-md:min-h-11 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-300/30 dark:border-white/10 dark:bg-[#1f1712]/80 dark:text-white"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addPlatingStep();
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={addPlatingStep}
                          className="inline-flex h-9 w-9 max-md:h-11 max-md:w-11 items-center justify-center rounded-xl bg-orange-500 text-[#1a0f05] transition hover:bg-orange-400 shrink-0"
                          title={t("studio.recipe.addPlating")}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      {platingSteps.length > 0 && (
                        <ol className="mt-3 space-y-2">
                          {platingSteps.map((step, idx) => (
                            <li
                              key={idx}
                              className="fs-rise flex items-center justify-between gap-3 rounded-xl bg-black/[0.02] p-2.5 text-xs text-gray-700 dark:bg-white/5 dark:text-gray-200"
                            >
                              <span className="font-semibold">
                                {idx + 1}. {step}
                              </span>
                              <button
                                type="button"
                                onClick={() => removePlatingStep(idx)}
                                className="text-gray-400 hover:text-gray-600 dark:hover:text-white"
                                title={t("common.delete")}
                                aria-label={t("common.delete")}
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  </Field>
                </div>

                {/* Step 2 Navigation */}
                <div className="flex items-center justify-between pt-4 border-t border-black/5 dark:border-white/5">
                  <button
                    type="button"
                    onClick={() => setActiveStep(1)}
                    className="inline-flex items-center gap-2 rounded-2xl border border-black/8 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-black/[0.03] dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>{t("studio.steps.prev")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveStep(3)}
                    className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-6 py-3 text-sm font-semibold text-[#1a0f05] shadow-sm transition hover:bg-orange-400"
                  >
                    <span>{t("studio.steps.next")}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Média & Diffusion */}
            {activeStep === 3 && (
              <div key="step-3" className="fs-rise space-y-6">
                {/* Thumbnail upload with crash-proof preview & safe API */}
                <Field label={t("studio.broadcast.thumbnail")}>
                  <div className="rounded-2xl border border-black/8 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.04]">
                    <div className="mb-3 flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-white/70">
                      <ImageIcon aria-hidden="true" className="h-4 w-4" />
                      <span>{t("studio.broadcast.thumbnail")}</span>
                    </div>

                    <div className="space-y-4">
                      {/* File upload zone */}
                      <div className="rounded-xl border border-dashed border-black/10 bg-white p-4 dark:border-white/10 dark:bg-[#1f1712]/80">
                        <input
                          id="thumbnail-file"
                          type="file"
                          accept="image/*"
                          onChange={handleFileChange}
                          className="hidden"
                        />

                        <label
                          htmlFor="thumbnail-file"
                          className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-[#1a0f05] transition hover:bg-orange-400"
                        >
                          <Upload aria-hidden="true" className="h-4 w-4" />
                          {t("studio.broadcast.chooseImageDevice")}
                        </label>

                        <p className="mt-2 text-center text-xs text-gray-500 dark:text-white/45">
                          {t("studio.broadcast.fileFormats")}
                        </p>

                        {thumbnailFile && safeThumbnailPreview ? (
                          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-orange-500/20 bg-orange-500/5 p-3 dark:border-orange-500/20 dark:bg-orange-500/10">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-black/10">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={safeThumbnailPreview}
                                  alt={t("studio.broadcast.previewAlt")}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                                  {thumbnailFile.name}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-white/45">
                                  {(thumbnailFile.size / 1024 / 1024).toFixed(2)} Mo
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              aria-label={t("studio.broadcast.removeImageAria")}
                              onClick={removeSelectedFile}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-gray-700 ring-1 ring-black/5 transition hover:bg-gray-100 dark:bg-white/10 dark:text-white dark:ring-white/10 dark:hover:bg-white/15"
                            >
                              <X aria-hidden="true" className="h-4 w-4" />
                            </button>
                          </div>
                        ) : null}
                      </div>

                      {/* Image URL fallback */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-white/45">
                          {t("studio.broadcast.orPasteUrl")}
                        </label>
                        <div className="flex items-center gap-3 rounded-xl border border-black/8 bg-white px-4 py-3 dark:border-white/10 dark:bg-[#1f1712]/80">
                          <ImageIcon
                            aria-hidden="true"
                            className="h-5 w-5 shrink-0 text-gray-400 dark:text-white/40"
                          />

                          <input
                            aria-label={t("studio.broadcast.thumbnail")}
                            placeholder={t("studio.broadcast.imagePlaceholder")}
                            value={imageUrl}
                            onChange={(e) => {
                              setImageUrl(e.target.value);
                              if (e.target.value.trim() && thumbnailFile) {
                                selectThumbnail(null);
                              }
                            }}
                            className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 dark:text-white dark:placeholder:text-white/35"
                          />
                          {imageUrl && (
                            <button
                              type="button"
                              onClick={() => setImageUrl("")}
                              className="text-gray-400 hover:text-gray-600 dark:hover:text-white"
                              title={t("studio.broadcast.clearUrl")}
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </Field>

                {/* Date & Time: revealed once the streamer chooses to schedule */}
                {showSchedule && (
                <div className="fs-slide-down space-y-3 rounded-2xl border border-orange-200/70 bg-orange-50/60 p-4 dark:border-orange-500/20 dark:bg-orange-500/5">
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                  {t("studio.broadcast.scheduleHint")}
                </p>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <Field label={t("studio.broadcast.dateField")}>
                    <div className="flex w-full items-center gap-3 rounded-2xl border border-black/8 bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]">
                      <Calendar
                        aria-hidden="true"
                        className="h-5 w-5 shrink-0 text-gray-400 dark:text-white/40"
                      />

                      <input
                        type="date"
                        aria-label={t("studio.broadcast.dateAria")}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full min-w-0 bg-transparent text-sm text-gray-900 outline-none dark:text-white"
                      />
                    </div>
                  </Field>

                  <Field label={t("studio.broadcast.timeField")}>
                    <div className="flex w-full items-center gap-3 rounded-2xl border border-black/8 bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.04]">
                      <Clock
                        aria-hidden="true"
                        className="h-5 w-5 shrink-0 text-gray-400 dark:text-white/40"
                      />

                      <input
                        type="time"
                        aria-label={t("studio.broadcast.timeAria")}
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                        className="w-full min-w-0 bg-transparent text-sm text-gray-900 outline-none dark:text-white"
                      />
                    </div>
                  </Field>
                </div>
                </div>
                )}

                {/* Duration */}
                <Field label={t("studio.broadcast.durationField")}>
                  <div className="rounded-2xl border border-black/8 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.04]">
                    <div className="mb-4 space-y-2.5">
                      <span className="block text-sm font-semibold">{t("studio.broadcast.plannedDuration")}</span>

                      <NumberStepper
                        value={duration}
                        onChange={setDuration}
                        min={10}
                        max={180}
                        step={5}
                        ariaLabel={t("studio.broadcast.durationAria")}
                      />
                    </div>

                    <input
                      type="range"
                      aria-label={t("studio.broadcast.durationAria")}
                      min={10}
                      max={180}
                      step={5}
                      value={duration}
                      onChange={(e) => setDuration(Number(e.target.value))}
                      className="w-full accent-orange-500"
                    />

                    <div className="mt-3 flex flex-wrap gap-2">
                      {[30, 45, 60, 90].map((item) => (
                        <Chip
                          key={item}
                          active={duration === item}
                          onClick={() => setDuration(item)}
                          label={`${item} min`}
                        />
                      ))}
                    </div>
                  </div>
                </Field>

                {/* Action Buttons */}
                <div className="space-y-4 pt-4 border-t border-black/5 dark:border-white/5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setActiveStep(2)}
                      className="inline-flex items-center gap-2 rounded-2xl border border-black/8 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-black/[0.03] dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>{t("studio.steps.prev")}</span>
                    </button>
                  </div>

                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-black/8 bg-white/70 p-4 text-sm dark:border-white/10 dark:bg-white/[0.04]">
                    <input
                      type="checkbox"
                      checked={replays}
                      onChange={(e) => setReplays(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-orange-500"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold text-gray-900 dark:text-white">
                        {t("studio.broadcast.replayLabel")}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-600 dark:text-gray-400">
                        {replays ? t("studio.broadcast.replayOn") : t("studio.broadcast.replayOff")}
                      </span>
                    </span>
                  </label>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={onSaveDraft}
                      disabled={status !== "idle" || !canCreate}
                      className="rounded-2xl border border-black/8 bg-white px-5 py-3 text-sm font-semibold text-gray-900 transition hover:bg-black/[0.03] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                    >
                      {t("studio.broadcast.saveDraft")}
                    </button>

                    <button
                      type="button"
                      onClick={showSchedule ? onSchedule : openSchedule}
                      disabled={
                        status !== "idle" ||
                        !canCreate ||
                        (showSchedule && !canSchedule)
                      }
                      className="rounded-2xl bg-orange-500 px-6 py-3 text-sm font-semibold text-[#1a0f05] shadow-sm transition hover:bg-orange-400 disabled:opacity-50"
                      title={
                        canCreate
                          ? undefined
                          : t("studio.broadcast.scheduleTooltip")
                      }
                    >
                      {showSchedule
                        ? t("studio.broadcast.scheduleConfirm")
                        : t("studio.broadcast.scheduleBtn")}
                    </button>

                    {showSchedule && (
                      <button
                        type="button"
                        onClick={() => setShowSchedule(false)}
                        disabled={status !== "idle"}
                        className="rounded-2xl px-3 py-3 text-sm font-semibold text-gray-600 transition hover:text-orange-600 disabled:opacity-50 dark:text-gray-300 dark:hover:text-orange-300"
                      >
                        {t("studio.broadcast.scheduleCancel")}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onGoLiveNow}
                      disabled={status !== "idle" || !canCreate}
                      className="inline-flex items-center gap-2 rounded-2xl bg-gray-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-50 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 shadow-md"
                    >
                      <Video aria-hidden="true" className="h-4 w-4" />
                      {t("studio.broadcast.startNowBtn")}
                    </button>
                  </div>

                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {replays ? t("broadcast.recordingNotice") : t("broadcast.noReplayNotice")}
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-200"
                  >
                    <p>{error}</p>

                    {error.includes(
                      "you already have an active or scheduled live"
                    ) && (
                      <button
                        type="button"
                        onClick={onForceEndLive}
                        disabled={endingLive}
                        className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                      >
                        {endingLive
                          ? t("studio.broadcast.stoppingLive")
                          : t("studio.broadcast.stopActiveLive")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Sticky Preview Column */}
          <aside className="space-y-6">
            <div className="sticky top-6">
              <StudioPreviewCard
                safeImage={safeImage}
                previewTitle={previewTitle}
                previewTags={previewTags}
                date={date}
                time={time}
              />
            </div>
          </aside>
        </div>
      </div>

      <HomeFooter />
    </div>
  );
}
