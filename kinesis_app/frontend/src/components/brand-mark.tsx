import type { CSSProperties } from "react";

type BrandMarkStyle = CSSProperties & {
  "--brand-mark-height": string;
  "--brand-mark-width": string;
};

type BrandMarkProps = {
  className?: string;
  height: number;
  width: number;
};

export default function BrandMark({
  className,
  height,
  width,
}: BrandMarkProps) {
  const style: BrandMarkStyle = {
    "--brand-mark-height": `${height}px`,
    "--brand-mark-width": `${width}px`,
  };

  return (
    <span
      aria-hidden="true"
      className={`brand-mark${className ? ` ${className}` : ""}`}
      style={style}
    />
  );
}
