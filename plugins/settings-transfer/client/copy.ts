import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useCallback } from "react";

export function useCopy() {
  const toast = useToast();
  return useCallback(
    async (text: string) => {
      try {
        await copyText(text);
        toast.show("Copied", { variant: "success" });
      } catch {
        toast.error("Could not copy. Select the text and copy it yourself.");
      }
    },
    [toast],
  );
}
