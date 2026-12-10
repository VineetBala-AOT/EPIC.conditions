// Report type names. These exact strings are stored in reports.report_type and
// drive type-specific form fields, so compare against these, never retype them.
export const PSN_TYPE = "Project Status Notification";
export const CN_TYPE = "Compliance Notification";
export const CSR_TYPE = "Compliance Self-Report";
export const MP_TYPE = "Management Plan Associated Report";
export const MT_TYPE = "Monitoring/Technical Report";

export const REPORT_TYPES = [
  { value: MP_TYPE, label: MP_TYPE },
  { value: CN_TYPE, label: CN_TYPE },
  { value: CSR_TYPE, label: CSR_TYPE },
  { value: PSN_TYPE, label: PSN_TYPE },
  { value: MT_TYPE, label: MT_TYPE },
];

// Report phases are not hardcoded: they come from the API (GET /reports/phases,
// see useGetReportPhases), which reads the report_phases table.

// Frequencies offered in the Reports drop-downs, in display order (most to
// least frequent, then Other). Every report type currently offers the same list.
const FREQUENCY_OPTIONS = [
  { value: "As Needed", label: "As Needed" },
  { value: "One Time", label: "One Time" },
  { value: "Monthly", label: "Monthly" },
  { value: "Quarterly", label: "Quarterly" },
  { value: "Semi-Annually", label: "Semi-Annually" },
  { value: "Annually", label: "Annually" },
  { value: "Other", label: "Other" },
];

export const REPORT_FREQUENCIES = FREQUENCY_OPTIONS;

export const PSN_FREQUENCIES = FREQUENCY_OPTIONS;

export const getFrequencies = (reportType: string) => {
  if (reportType === PSN_TYPE) return PSN_FREQUENCIES;
  if (reportType === CN_TYPE) return COMPLIANCE_NOTIFICATION_FREQUENCIES;
  if (reportType === CSR_TYPE) return COMPLIANCE_SELF_REPORT_FREQUENCIES;
  if (reportType === MP_TYPE) return MANAGEMENT_PLAN_FREQUENCIES;
  if (reportType === MT_TYPE) return MONITORING_TECHNICAL_FREQUENCIES;
  return REPORT_FREQUENCIES;
};

export const MANAGEMENT_PLAN_FREQUENCIES = FREQUENCY_OPTIONS;

export const COMPLIANCE_SELF_REPORT_FREQUENCIES = FREQUENCY_OPTIONS;

export const MONITORING_TECHNICAL_FREQUENCIES = FREQUENCY_OPTIONS;

export const COMPLIANCE_NOTIFICATION_FREQUENCIES = FREQUENCY_OPTIONS;

export const PSN_SUBMISSION_TYPES = [
  { value: "Primary Contact Notification", label: "Primary Contact Notification" },
  { value: "Phase Status Notification", label: "Phase Status Notification" },
];
