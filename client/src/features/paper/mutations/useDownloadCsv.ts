import { useMutation } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";

import { downloadBlob } from "../utils/download";
import { extractBlobErrorMessage } from "../utils/error";

// PA-20.9 / PA-10.13: runs an export request and saves the CSV it returns.
export function useDownloadCsv() {
  return useMutation({
    mutationFn: async ({
      request,
      filename,
    }: {
      request: () => Promise<Blob>;
      filename: string;
    }) => {
      downloadBlob(await request(), filename);
    },

    onError: async (error) => {
      toast.add({
        title: "Export failed",
        description: await extractBlobErrorMessage(error, "Failed to export"),
        type: "error",
      });
    },
  });
}
