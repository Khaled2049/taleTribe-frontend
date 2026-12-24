import { BookCoverFallback } from "@/components/story/BookCoverFallback";
import { cn } from "@/lib/utils";

interface ClubBookCoverProps {
  title: string;
  authors?: string[];
  thumbnail?: string;
  size?: "tiny";
  className?: string;
}

const ClubBookCover = ({
  title,
  authors,
  thumbnail,
  size,
  className,
}: ClubBookCoverProps) => (
  <div
    className={cn(
      "aspect-[2/3] shrink-0 overflow-hidden rounded-ns border border-ns-border",
      className,
    )}
  >
    {thumbnail ? (
      <img src={thumbnail} alt="" className="h-full w-full object-cover" />
    ) : (
      <BookCoverFallback
        title={title}
        author={authors?.join(", ")}
        size={size}
      />
    )}
  </div>
);

export default ClubBookCover;
