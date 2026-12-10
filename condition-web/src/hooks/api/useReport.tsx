import { ReportModel, ReportSubmissionModel } from "@/models/ConditionAttribute";
import { submitRequest } from "@/utils/axiosUtils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { defaultUseQueryOptions } from "./constants";
import { useInvalidateConditionApprovalCaches } from "./useInvalidateConditionApprovalCaches";
import { Options } from "./types";

const REPORTS_KEY = "reports";
const REPORT_PHASES_KEY = "report-phases";

const fetchReportPhases = async () => {
  const data = await submitRequest<{ phases: string[] }>({ url: "/reports/phases" });
  return data.phases;
};

/** Active report phases, in chronological order, from the report_phases table. */
export const useGetReportPhases = () =>
  useQuery({
    queryKey: [REPORT_PHASES_KEY],
    queryFn: fetchReportPhases,
    ...defaultUseQueryOptions,
    // Reference data that rarely changes: fetch once per session.
    staleTime: Infinity,
  });

const fetchReports = (conditionId: number) =>
  submitRequest<ReportModel[]>({ url: `/reports/condition/${conditionId}` });

export const useGetReports = (conditionId?: number) =>
  useQuery({
    queryKey: [REPORTS_KEY, conditionId],
    queryFn: () => fetchReports(conditionId!),
    enabled: Boolean(conditionId),
    ...defaultUseQueryOptions,
    refetchOnMount: true,
  });

export const useCreateReport = (conditionId?: number, options?: Options) => {
  const queryClient = useQueryClient();
  const invalidateApprovalCaches = useInvalidateConditionApprovalCaches();
  return useMutation({
    mutationFn: (payload: Partial<ReportModel> & { submissions: Array<{ phases: string[]; frequency: string; timing: string }> }) => {
      if (!conditionId) return Promise.reject(new Error("Condition ID is required"));
      return submitRequest<ReportModel>({
        url: `/reports/condition/${conditionId}`,
        method: "post",
        data: payload,
      });
    },
    ...options,
    onSuccess: (data) => {
      queryClient.removeQueries({ queryKey: [REPORTS_KEY, conditionId] });
      invalidateApprovalCaches();
      options?.onSuccess?.(data);
    },
  });
};

export const usePatchReport = (options?: Options) => {
  return useMutation({
    mutationFn: ({ reportId, payload }: { reportId: number; payload: Partial<ReportModel> }) =>
      submitRequest<ReportModel>({
        url: `/reports/${reportId}`,
        method: "patch",
        data: payload,
      }),
    ...options,
  });
};

export const useRemoveReport = (conditionId?: number, options?: Options) => {
  const queryClient = useQueryClient();
  const invalidateApprovalCaches = useInvalidateConditionApprovalCaches();
  return useMutation({
    mutationFn: (reportId: number) =>
      submitRequest({ url: `/reports/${reportId}`, method: "delete" }),
    ...options,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [REPORTS_KEY, conditionId] });
      invalidateApprovalCaches();
      options?.onSuccess?.(data);
    },
  });
};

export const useAddReportSubmission = (conditionId?: number, options?: Options) => {
  const queryClient = useQueryClient();
  const invalidateApprovalCaches = useInvalidateConditionApprovalCaches();
  return useMutation({
    mutationFn: ({ reportId, payload }: { reportId: number; payload: { phases: string[]; frequency: string; timing: string } }) =>
      submitRequest<ReportSubmissionModel[]>({
        url: `/reports/${reportId}/submissions`,
        method: "post",
        data: payload,
      }),
    ...options,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [REPORTS_KEY, conditionId] });
      invalidateApprovalCaches();
      options?.onSuccess?.(data);
    },
  });
};

export const usePatchReportSubmission = (conditionId?: number, options?: Options) => {
  const queryClient = useQueryClient();
  const invalidateApprovalCaches = useInvalidateConditionApprovalCaches();
  return useMutation({
    mutationFn: ({ submissionId, payload }: { submissionId: number; payload: Partial<ReportSubmissionModel> }) =>
      submitRequest<ReportSubmissionModel>({
        url: `/reports/submissions/${submissionId}`,
        method: "patch",
        data: payload,
      }),
    ...options,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [REPORTS_KEY, conditionId] });
      invalidateApprovalCaches();
      options?.onSuccess?.(data);
    },
  });
};

export const useRemoveReportSubmission = (conditionId?: number, options?: Options) => {
  const queryClient = useQueryClient();
  const invalidateApprovalCaches = useInvalidateConditionApprovalCaches();
  return useMutation({
    mutationFn: (submissionId: number) =>
      submitRequest({ url: `/reports/submissions/${submissionId}`, method: "delete" }),
    ...options,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [REPORTS_KEY, conditionId] });
      invalidateApprovalCaches();
      options?.onSuccess?.(data);
    },
  });
};
