/** Release switch: on in dev, and in a build only when set to "true". */
export function tourFlag(value: string | undefined, dev: boolean): boolean {
  return value === undefined || value === "" ? dev : value === "true";
}

export const tourEnabled = tourFlag(
  import.meta.env.VITE_ENABLE_PRODUCT_TOUR,
  import.meta.env.DEV,
);
