import API from "@/lib/api";
import type { PhoneContact } from "@/lib/contacts";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export interface ImportResult {
  imported: number;
  duplicates: number;
  invalid: number;
}

export const useImportContacts = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (contacts: PhoneContact[]): Promise<ImportResult> => {
      const res = await API.post("/company/customer/import", { contacts });
      return res.data.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["customers"] }),
  });
};

export const useSetOptOut = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, optOut }: { id: string; optOut: boolean }) =>
      API.put(`/company/customer/${id}/opt-out`, { optOut }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["customers"] }),
  });
};
