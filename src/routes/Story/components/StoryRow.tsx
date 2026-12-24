import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useState, useRef, useEffect } from "react";
import { FaUpload, FaMagic, FaTimes } from "react-icons/fa";
import {
  Eye,
  Heart,
  Star,
  PenLine,
  Trash2,
  EyeOff,
  MoreHorizontal,
  DollarSign,
  Loader2,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { StoryMetadata } from "@novelsync/story-data-client";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { publishDescription } from "@/lib/chapterRelease";
import { storyWorkspaceRepo } from "@novelsync/story-data-client";
import { BookCoverFallback } from "@/components/story/BookCoverFallback";

interface StoryRowProps {
  story: StoryMetadata & {
    earnings?: { eth: string; usdc: string };
  };
  onEdit: (id: string) => void;
  /** Hover, focus or press on an edit control, before the click lands. */
  onEditIntent?: (id: string) => void;
  onDelete: (id: string) => void;
  onPublish: (id: string) => void;
  onUnpublish: (id: string) => void;
  onEditDetails: (id: string) => void;
  onImageUpdate?: (
    id: string,
    imageFile: File | null,
    previewUrl: string | null,
  ) => void;
  isLoading?: boolean;
}

const formatNumber = (n: number) => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toString();
};

const formatWordCount = (n?: number) => {
  if (!n) return null;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k words`;
  return `${n} ${n === 1 ? "word" : "words"}`;
};

const formatRelativeDate = (date: Date) => {
  const diff = Date.now() - new Date(date).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
};

export const StoryRow = ({
  story,
  onEdit,
  onEditIntent,
  onDelete,
  onPublish,
  onUnpublish,
  onEditDetails,
  onImageUpdate,
  isLoading = false,
}: StoryRowProps) => {
  const [showImagePanel, setShowImagePanel] = useState(false);
  const [showAiPrompt, setShowAiPrompt] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [showLightbox, setShowLightbox] = useState(false);
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [showUnpublishConfirm, setShowUnpublishConfirm] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const imagePanelRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        imagePanelRef.current &&
        !imagePanelRef.current.contains(e.target as Node)
      ) {
        setShowImagePanel(false);
        setShowAiPrompt(false);
      }
    };
    if (showImagePanel || showAiPrompt) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showAiPrompt, showImagePanel]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowLightbox(false);
    };
    if (showLightbox) document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [showLightbox]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onImageUpdate) {
      onImageUpdate(story.id, file, URL.createObjectURL(file));
      setShowImagePanel(false);
    }
  };

  const handleRemoveImage = () => {
    if (onImageUpdate) {
      onImageUpdate(story.id, null, null);
      setShowImagePanel(false);
    }
  };

  const handleExportEpub = async () => {
    setIsExporting(true);
    try {
      const { fetchCoverAsset, buildEpub, toEpubFilename, downloadBlob } =
        await import("@/utils/epubExport");
      const chapters = await storyWorkspaceRepo.getChaptersByStoryId(
        story.id,
        story.userId,
      );
      if (chapters.length === 0) {
        toast.error("This story has no chapters to export yet.");
        return;
      }
      const cover = await fetchCoverAsset(
        story.coverImageUrl || story.thumbnailUrl,
      );
      const blob = await buildEpub(story, story.id, chapters, cover);
      downloadBlob(blob, toEpubFilename(story.title));
      toast.success("EPUB downloaded.");
    } catch (error) {
      console.error("Error exporting EPUB:", error);
      toast.error("Failed to export EPUB. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleGenerateWithAI = async () => {
    if (!aiPrompt.trim()) return;
    setIsGenerating(true);
    setGenerationError(null);
    try {
      const { generateCover } = await import("@/cloudFunctions/images");
      const result = await generateCover(aiPrompt);
      if (onImageUpdate) {
        onImageUpdate(story.id, result.file, result.imageUrl);
      }
      setShowAiPrompt(false);
      setShowImagePanel(false);
      setAiPrompt("");
    } catch (error) {
      setGenerationError(
        error instanceof Error ? error.message : "Failed to generate image",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const hasEarnings =
    story.earnings &&
    (parseFloat(story.earnings.eth) > 0 || parseFloat(story.earnings.usdc) > 0);

  const intent = () => onEditIntent?.(story.id);
  return (
    <>
      <div
        data-cy="shelf-story"
        className={`relative flex items-center gap-3 py-3.5 sm:gap-4 ${
          isLoading ? "opacity-50 pointer-events-none" : ""
        }`}
      >
        <div ref={imagePanelRef} className="relative shrink-0">
          <button
            type="button"
            aria-label={`Cover for ${story.title}`}
            aria-expanded={showImagePanel}
            onClick={() =>
              onImageUpdate
                ? setShowImagePanel(!showImagePanel)
                : setShowLightbox(true)
            }
            className="block h-14 w-10 overflow-hidden rounded shadow-ns-sm ring-1 ring-ns-border transition-opacity hover:opacity-80"
          >
            {story.thumbnailUrl || story.coverImageUrl ? (
              <img
                src={story.thumbnailUrl || story.coverImageUrl}
                alt=""
                width={40}
                height={56}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            ) : (
              <BookCoverFallback
                title={story.title}
                author={story.author}
                size="small"
              />
            )}
          </button>

          {/* Image management panel */}
          {showImagePanel && (
            <div className="absolute top-0 left-14 z-20 bg-ns-elevated border border-ns-border rounded-ns-lg shadow-ns-lg py-1.5 min-w-[196px]">
              {story.coverImageUrl && (
                <button
                  onClick={() => {
                    setShowImagePanel(false);
                    setShowLightbox(true);
                  }}
                  className="w-full px-3 py-2 text-left text-sm font-ui text-ns-ink hover:bg-ns-surface-hover flex items-center gap-2.5"
                >
                  <Eye className="w-3.5 h-3.5 text-ns-ink-muted" />
                  View full cover
                </button>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full px-3 py-2 text-left text-sm font-ui text-ns-ink hover:bg-ns-surface-hover flex items-center gap-2.5"
              >
                <FaUpload className="w-3.5 h-3.5 text-ns-ink-muted" />
                Upload image
              </button>
              <button
                onClick={() => {
                  setShowAiPrompt(true);
                  setShowImagePanel(false);
                }}
                className="w-full px-3 py-2 text-left text-sm font-ui text-ns-ink hover:bg-ns-surface-hover flex items-center gap-2.5"
              >
                <FaMagic className="w-3.5 h-3.5 text-ns-ink-muted" />
                Generate with AI
              </button>
              {story.coverImageUrl && (
                <>
                  <div className="my-1 border-t border-ns-border" />
                  <button
                    onClick={handleRemoveImage}
                    className="w-full px-3 py-2 text-left text-sm font-ui text-ns-destructive hover:bg-ns-surface-hover flex items-center gap-2.5"
                  >
                    <FaTimes className="w-3.5 h-3.5" />
                    Remove image
                  </button>
                </>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>
          )}

          {/* AI prompt panel */}
          {showAiPrompt && (
            <div className="absolute top-0 left-12 z-30 bg-ns-elevated border border-ns-border rounded-ns-lg shadow-ns-lg p-4 w-72 max-w-[calc(100vw-5rem)]">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-ui text-sm font-medium text-ns-ink">
                  Generate cover
                </h4>
                <button
                  onClick={() => {
                    setShowAiPrompt(false);
                    setAiPrompt("");
                    setGenerationError(null);
                  }}
                  className="text-ns-ink-muted hover:text-ns-ink transition-colors"
                >
                  <FaTimes className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe the cover art..."
                className="w-full p-2.5 text-sm font-ui border border-ns-border rounded-ns bg-ns-surface text-ns-ink placeholder-ns-ink-muted resize-none focus:outline-none focus:ring-1 focus:ring-ns-accent"
                rows={3}
                disabled={isGenerating}
              />
              {generationError && (
                <p className="text-ns-destructive text-xs mt-1">
                  {generationError}
                </p>
              )}
              <button
                onClick={handleGenerateWithAI}
                disabled={isGenerating || !aiPrompt.trim()}
                className="mt-2.5 w-full py-2 text-sm font-ui font-medium text-white bg-ns-accent hover:bg-ns-accent-hover rounded-ns transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <FaMagic className="w-3.5 h-3.5" />
                    Generate
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-xl leading-tight">
            <button
              type="button"
              title={story.title}
              className="block w-full truncate text-left font-heading hover:text-ns-accent"
              onClick={() => onEdit(story.id)}
              onPointerEnter={intent}
              onPointerDown={intent}
              onFocus={intent}
            >
              {story.title}
            </button>
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-ui text-xs text-ns-ink-secondary">
            <span>
              {story.chapterCount}{" "}
              {story.chapterCount === 1 ? "chapter" : "chapters"}
            </span>
            {!!story.wordCount && (
              <span className="hidden sm:inline">
                · &nbsp;{formatWordCount(story.wordCount)}
              </span>
            )}
            <span className="hidden sm:inline">
              · &nbsp;Updated {formatRelativeDate(story.updatedAt)}
            </span>
            <span className="sm:hidden">
              · &nbsp;{story.isPublished ? "Published" : "Draft"}
            </span>
          </div>
        </div>
        <span className="hidden w-24 items-center gap-2 font-ui text-xs text-ns-ink-secondary sm:flex">
          <span
            className={`h-1.5 w-1.5 rounded-full ${story.isPublished ? "bg-emerald-600" : "bg-ns-ink-muted"}`}
          />
          {story.isPublished ? "Published" : "Draft"}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            aria-label={`Write ${story.title}`}
            onClick={() => onEdit(story.id)}
            onPointerEnter={intent}
            onFocus={intent}
            className="inline-flex items-center gap-1.5 rounded-ns border border-ns-border px-2.5 py-2 font-ui text-xs font-medium hover:border-ns-border-strong hover:bg-ns-surface-hover"
          >
            <PenLine size={13} />{" "}
            <span className="hidden sm:inline">Write</span>
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label={`More actions for ${story.title}`}
                className="flex h-9 w-8 items-center justify-center rounded-ns text-ns-ink-secondary hover:bg-ns-surface-hover"
              >
                <MoreHorizontal size={18} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              collisionPadding={12}
              className="min-w-48 font-ui [&_[role=menuitem]]:cursor-pointer [&_[role=menuitem]]:gap-2.5 [&_[role=menuitem]]:py-2"
            >
              <DropdownMenuItem onSelect={() => onEditDetails(story.id)}>
                <PenLine size={14} />
                Edit details
              </DropdownMenuItem>
              {onImageUpdate && (
                <DropdownMenuItem onSelect={() => setShowImagePanel(true)}>
                  <FaUpload size={14} />
                  Change cover
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                disabled={isExporting}
                onSelect={() => void handleExportEpub()}
              >
                {isExporting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                {isExporting ? "Exporting…" : "Export as EPUB"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {story.isPublished ? (
                <DropdownMenuItem
                  onSelect={() => setShowUnpublishConfirm(true)}
                >
                  <EyeOff size={14} />
                  Unpublish
                </DropdownMenuItem>
              ) : (
                <>
                  <DropdownMenuItem
                    onSelect={() => setShowPublishConfirm(true)}
                  >
                    <Eye size={14} />
                    Publish
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-ns-destructive focus:text-ns-destructive"
                    onSelect={() => setShowDeleteConfirm(true)}
                  >
                    <Trash2 size={14} />
                    Delete story
                  </DropdownMenuItem>
                </>
              )}
              {/* Stats + earnings */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5 empty:hidden">
                {(story.views > 0 ||
                  story.likes > 0 ||
                  !!story.averageRating) && (
                  <div className="flex items-center gap-3 text-xs font-ui text-ns-ink-muted">
                    {story.views > 0 && (
                      <span className="flex items-center gap-1">
                        <Eye className="w-3 h-3" />
                        {formatNumber(story.views)}
                      </span>
                    )}
                    {story.likes > 0 && (
                      <span className="flex items-center gap-1">
                        <Heart className="w-3 h-3" />
                        {formatNumber(story.likes)}
                      </span>
                    )}
                    {!!story.averageRating && (
                      <span className="flex items-center gap-1">
                        <Star className="w-3 h-3 fill-ns-gold text-ns-gold" />
                        {story.averageRating.toFixed(1)}
                        {!!story.ratingsCount && (
                          <span className="opacity-60">
                            ({story.ratingsCount})
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                )}

                {hasEarnings && (
                  <div className="flex items-center gap-3 text-xs font-ui">
                    {parseFloat(story.earnings!.eth) > 0 && (
                      <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <DollarSign className="w-3 h-3" />
                        {parseFloat(story.earnings!.eth).toFixed(4)} ETH
                      </span>
                    )}
                    {parseFloat(story.earnings!.usdc) > 0 && (
                      <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium">
                        <DollarSign className="w-3 h-3" />
                        {parseFloat(story.earnings!.usdc).toFixed(2)} USDC
                      </span>
                    )}
                  </div>
                )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Loading overlay */}
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-ns-accent" />
          </div>
        )}
      </div>

      {/* Lightbox */}
      {showLightbox && story.coverImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80"
          onClick={() => setShowLightbox(false)}
        >
          <div
            className="relative max-w-3xl max-h-[90vh] mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowLightbox(false)}
              className="absolute -top-10 right-0 text-white hover:text-gray-300 transition-colors"
            >
              <FaTimes className="w-6 h-6" />
            </button>
            <img
              src={story.coverImageUrl}
              alt={story.title}
              className="max-w-full max-h-[80vh] object-contain rounded-ns-lg"
            />
            {onImageUpdate && (
              <div className="flex justify-center gap-3 mt-4">
                <button
                  onClick={() => {
                    setShowLightbox(false);
                    setShowImagePanel(true);
                  }}
                  className="px-4 py-2 text-sm font-ui font-medium text-white bg-white/10 hover:bg-white/20 rounded-ns transition-colors flex items-center gap-2"
                >
                  <FaUpload className="w-3.5 h-3.5" />
                  Change cover
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Publish confirmation */}
      <ConfirmDialog
        open={showPublishConfirm}
        onOpenChange={setShowPublishConfirm}
        title="Publish story?"
        description={publishDescription(story.title)}
        confirmLabel="Publish"
        cancelLabel="Cancel"
        onConfirm={() => onPublish(story.id)}
      />

      {/* Unpublish confirmation */}
      <ConfirmDialog
        open={showUnpublishConfirm}
        onOpenChange={setShowUnpublishConfirm}
        title="Unpublish story?"
        description={`"${story.title}" will be hidden from readers and returned to draft. You can publish it again at any time.`}
        confirmLabel="Unpublish"
        cancelLabel="Keep published"
        onConfirm={() => onUnpublish(story.id)}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title="Delete story?"
        description={`"${story.title}" will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete story"
        cancelLabel="Keep story"
        variant="danger"
        onConfirm={() => onDelete(story.id)}
      />
    </>
  );
};
