import { createContext, useContext } from "react";
import { fontSizes, type FontSizes } from "./theme.ts";

/** Most components get only the theme's colours, so the sizes reach them from the surface that renders them. */
export const FontSizeContext = createContext<FontSizes>(fontSizes({}));

export function useFontSizes(): FontSizes {
  return useContext(FontSizeContext);
}
