import React, { useState, useEffect } from "react";
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Box,
  Chip,
  CircularProgress,
  Button,
  Grid,
  TableContainer,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TextField,
  Typography,
  Stack,
  IconButton,
  Tooltip
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import EditIcon from "@/components/Shared/Icons/EditIcon";
import SaveAltIcon from "@mui/icons-material/SaveAlt";
import { IndependentAttributeModel, ManagementPlanModel } from "@/models/ConditionAttribute";
import { BCDesignTokens } from "epic.theme";
import { notify } from "@/components/Shared/Snackbar/snackbarStore";
import { CONDITION_KEYS } from "../../ConditionAttribute/Constants";
import { QUERY_KEY } from "@/hooks/api/constants";
import ConditionAttributeRow from "../../ConditionAttribute/Independent/ConditionAttributeRow";
import { ConditionModel } from "@/models/Condition";
import { usePatchManagementPlan } from "@/hooks/api/useManagementPlan";
import { useUpdateConditionAttributeDetails, useDeleteSingleConditionAttribute } from "@/hooks/api/useConditionAttribute";
import { useQueryClient } from "@tanstack/react-query";
import ErrorMessage from "../ErrorMessage";
import { ApproveButton } from "../ApproveButton";
import { validateRequiredAttributes } from "@/utils/attributeValidation";
import DeleteIcon from "@/components/Shared/Icons/DeleteIcon";
import AddIcon from '@mui/icons-material/Add';
import DeleteConfirmationModal from "./DeleteConfirmationModal";
import { useHasAllowedRoles, KeycloakRoles } from "@/hooks/useAuthorization";
import { useGetAttributes } from "@/hooks/api/useAttributeKey";
import AttributeModal from "../AttributeModal";
import DynamicFieldRenderer from "../DynamicFieldRenderer";
import { SELECT_OPTIONS } from "../Constants";

type Props = {
  attributes: ManagementPlanModel;
  title: string;
  condition: ConditionModel;
  setCondition: React.Dispatch<React.SetStateAction<ConditionModel>>;
  onDelete?: (planId: string) => void;
  hasLinkedReport?: boolean;
};

const ManagementPlanAccordion: React.FC<Props> = ({
    attributes,
    title,
    condition,
    setCondition,
    onDelete,
    hasLinkedReport = false,
}) => {
  const queryClient = useQueryClient();
  const canManage = useHasAllowedRoles([KeycloakRoles.MANAGE_CONDITIONS]);
  // A newly created plan is saved with an empty name. Open its name field in edit
  // mode by default so the user knows a name must be entered before confirming.
  const hasSavedName = (attributes.name ?? "").trim() !== "";
  const startInEditMode = !hasSavedName && canManage && !attributes.is_approved;
  const [editMode, setEditMode] = useState(startInEditMode);
  const [planName, setPlanName] = useState(attributes.name ?? "");
  const [expanded, setExpanded] = useState(false);

  const [isAnyRowEditing, setIsAnyRowEditing] = useState(false);
  const [isEditingPlanName, setIsEditingPlanName] = useState(startInEditMode);
  const [showEditingError, setShowEditingError] = useState(false);
  const [conditionAttributeError, setConditionAttributeError] = useState(false);
  const [isConsultationRequired, setIsConsultationRequired] = useState(false);
  const [isIEMRequired, setIsIEMRequired] = useState(false);
  const [attributeHasData, setAttributeHasData] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const isManagementRequired = true;
  const [planNameError, setPlanNameError] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedAttribute, setSelectedAttribute] = useState("");
  const [attributeValue, setAttributeValue] = useState("");
  const [otherValue, setOtherValue] = useState("");
  const [chips, setChips] = useState<string[]>([]);
  const [chipInput, setChipInput] = useState("");
  const [submissionMilestones, setSubmissionMilestones] = useState<string[]>([]);
  const [milestones, setMilestones] = useState<string[]>([]);

  const planId = !String(attributes.id).includes("-") ? Number(attributes.id) : undefined;

  const {
    data: attributesData,
    isPending: isAttributesLoading,
    isError: isAttributesError,
    refetch: refetchAttributes,
  } = useGetAttributes(condition.condition_id, planId);

  useEffect(() => {
    if (isAddModalOpen) {
      refetchAttributes();
    }
  }, [isAddModalOpen, refetchAttributes]);

  const handleAddConditionAttribute = () => {
    if (isAttributesLoading) {
      notify.info("Loading attributes, please wait...");
      return;
    }
    if (isAttributesError) {
      notify.error("Failed to load attributes");
      return;
    }
    setIsAddModalOpen(true);
  };

  const handleCloseAddModal = () => {
    setIsAddModalOpen(false);
    setSelectedAttribute("");
    setAttributeValue("");
    setOtherValue("");
    setChips([]);
    setChipInput("");
    setMilestones([]);
    setSubmissionMilestones([]);
  };

  const handleAttributeSelection = () => {
    if (!selectedAttribute) {
      notify.error("Please select an attribute before proceeding");
      return;
    }

    const formatArray = (arr: string[]) =>
      `{${arr.filter((item) => item.trim() !== "").map((item) => `"${item.replace(/"/g, '\\"')}"`).join(",")}}`;

    const newAttrValue =
      selectedAttribute === CONDITION_KEYS.PARTIES_REQUIRED
        ? formatArray(chips)
        : selectedAttribute === CONDITION_KEYS.MILESTONES_RELATED_TO_PLAN_SUBMISSION
        ? submissionMilestones.join(",")
        : selectedAttribute === CONDITION_KEYS.MILESTONES_RELATED_TO_PLAN_IMPLEMENTATION
        ? milestones.join(",")
        : otherValue !== ""
        ? otherValue
        : attributeValue;

    const updatedPlans = (condition.condition_attributes?.management_plans || []).map((plan) => {
      if (plan.id === attributes.id) {
        return {
          ...plan,
          attributes: [
            ...plan.attributes,
            {
              id: `temp-${selectedAttribute}-${Date.now()}`,
              key: selectedAttribute,
              value: newAttrValue,
            },
          ],
        };
      }
      return plan;
    });

    updateAttributes({
      requires_management_plan: true,
      condition_attribute: {
        independent_attributes: condition.condition_attributes?.independent_attributes || [],
        management_plans: updatedPlans,
        iem_terms: condition.condition_attributes?.iem_terms || [],
      },
    });

    handleCloseAddModal();
  };

  const renderAddEditableField = () => {
    const options = SELECT_OPTIONS[selectedAttribute];
    return (
      <DynamicFieldRenderer
        editMode={false}
        attributeData={{ key: selectedAttribute, value: attributeValue, setValue: setAttributeValue }}
        chipsData={{ chips, setChips, chipInput, setChipInput }}
        submissionMilestonesData={{ submissionMilestones, setSubmissionMilestones }}
        milestonesData={{ milestones, setMilestones }}
        otherData={{ otherValue, setOtherValue }}
        options={options}
      />
    );
  };

  const {
    mutateAsync: updatePlanName,
    isPending: isUpdating,
  } = usePatchManagementPlan(attributes.id, condition.condition_id, {
    onSuccess: () => {
      notify.success("Management plan name updated successfully");
    },
    onError: () => {
      notify.error("Failed to update management plan name");
    },
  });

  useEffect(() => {
    if (!attributes?.attributes) {
      setAttributeHasData(false);
      return;
    }

    // Check if any attribute value is non-empty
    const anyHasValue = attributes.attributes.some(attr => (attr.value ?? '').trim() !== '');

    setAttributeHasData(anyHasValue);

  }, [attributes]);

  useEffect(() => {
    const attrs = attributes.attributes || [];
    setIsConsultationRequired(
      attrs.some(
        (attr: IndependentAttributeModel) =>
          attr.key === CONDITION_KEYS.REQUIRES_CONSULTATION && attr.value === "true"
      )
    );
    setIsIEMRequired(
      attrs.some(
        (attr: IndependentAttributeModel) =>
          attr.key === CONDITION_KEYS.REQUIRES_IEM_TERMS_OF_ENGAGEMENT && attr.value === "true"
      )
    );
  }, [attributes.attributes]);

  const { data: conditionAttributeDetails, mutateAsync: updateAttributes } = useUpdateConditionAttributeDetails(
    condition.condition_id,
    {
        onSuccess: () => {
            notify.success("Condition attributes saved successfully");

            queryClient.invalidateQueries({
              queryKey: ["conditions", condition.condition_id],
            });
            queryClient.invalidateQueries({
              queryKey: [QUERY_KEY.CONDITIONSDETAIL],
            });
            queryClient.invalidateQueries({
              queryKey: [QUERY_KEY.ATTRIBUTEKEYS, condition.condition_id, planId],
            });
          },
          onError: () => {
            notify.error("Failed to save condition attributes");
          },
    }
  );

  const { mutateAsync: deleteSingleAttribute } = useDeleteSingleConditionAttribute(
    condition.condition_id,
    {
      onSuccess: () => {
        notify.success("Attribute deleted successfully");
        queryClient.invalidateQueries({ queryKey: ["conditions", condition.condition_id] });
        queryClient.invalidateQueries({ queryKey: [QUERY_KEY.CONDITIONSDETAIL] });
        queryClient.invalidateQueries({ queryKey: [QUERY_KEY.ATTRIBUTEKEYS, condition.condition_id, planId] });
      },
      onError: () => notify.error("Failed to delete attribute"),
    }
  );

  const handleDeleteAttribute = async (attributeToDelete: IndependentAttributeModel) => {
    await deleteSingleAttribute(Number(attributeToDelete.id));

    setCondition((prev) => ({
      ...prev,
      condition_attributes: {
        ...prev.condition_attributes,
        independent_attributes: prev.condition_attributes?.independent_attributes ?? [],
        iem_terms: prev.condition_attributes?.iem_terms ?? [],
        management_plans: (prev.condition_attributes?.management_plans || []).map((plan) => {
          if (plan.id === attributes.id) {
            return {
              ...plan,
              attributes: plan.attributes.filter((attr) => attr.id !== attributeToDelete.id),
            };
          }
          return plan;
        }),
      },
    }));
  };

  const handleUpdatePlan = async (
    updates: Partial<{ name: string; is_approved: boolean }>,
    afterSuccess?: () => void
  ) => {
    try {
      await updatePlanName(updates);
  
      // Locally update the condition state
      setCondition((prev) => {
        const updatedPlans = prev.condition_attributes?.management_plans?.map((plan) =>
          plan.id === attributes.id ? { ...plan, ...updates } : plan
        ) || [];
  
        return {
          ...prev,
          condition_attributes: {
            ...prev.condition_attributes,
            independent_attributes: prev.condition_attributes?.independent_attributes ?? [],
            iem_terms: prev.condition_attributes?.iem_terms ?? [],
            management_plans: updatedPlans,
          },
          subconditions: prev.subconditions,
        };
      });
  
      afterSuccess?.();
    } catch (err) {
      notify.error("Failed to update management plan.");
    }
  };  

  const handleSavePlanName = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const trimmedName = planName.trim();
    if (!trimmedName) {
      setPlanNameError(true);
      return;
    }
  
    setPlanNameError(false);
    setConditionAttributeError(false);
    handleUpdatePlan({ name: trimmedName }, () => setEditMode(false));
    setIsEditingPlanName(false);
  };

  useEffect(() => {
    if (conditionAttributeDetails?.management_plans) {
      setCondition((prevCondition) => ({
        ...prevCondition,
        condition_attributes: {
          independent_attributes: prevCondition.condition_attributes?.independent_attributes ?? [],
          management_plans: conditionAttributeDetails.management_plans,
          iem_terms: conditionAttributeDetails.iem_terms ?? prevCondition.condition_attributes?.iem_terms ?? [],
        },
      }));

      const allPlanAttributes = conditionAttributeDetails.management_plans.flatMap(
        (plan: ManagementPlanModel) => plan.attributes || []
      );

      const consultationRequired = allPlanAttributes.some(
        (attr: IndependentAttributeModel) =>
          attr.key === CONDITION_KEYS.REQUIRES_CONSULTATION && attr.value === "true"
      );
      setIsConsultationRequired(!!consultationRequired);

      const IEMRequired = allPlanAttributes.some(
        (attr: IndependentAttributeModel) =>
          attr.key === CONDITION_KEYS.REQUIRES_IEM_TERMS_OF_ENGAGEMENT && attr.value === "true"
      );
      setIsIEMRequired(!!IEMRequired);
    }
  }, [conditionAttributeDetails, setCondition]);

  const handleApprovePlan = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    const currentApproval = attributes.is_approved;

    // Name and required-attribute checks only apply when confirming (not when
    // un-confirming), and both run so that both error messages can show together.
    if (!currentApproval) {
      const isNameMissing = !hasSavedName && planName.trim() === "";
      const isValid = validateRequiredAttributes({
          attributes: attributes.attributes || [],
          isConsultationRequired,
          isIEMRequired,
          isManagementRequired,
      });

      setPlanNameError(isNameMissing);
      setConditionAttributeError(!isValid);

      if (isNameMissing || !isValid) {
          if (isNameMissing) {
            setEditMode(true);
            setIsEditingPlanName(true);
          }
          setShowEditingError(false);
          return;
      }
    }

    if (isAnyRowEditing || isEditingPlanName) {
        setShowEditingError(true);
        return;
    }

    setShowEditingError(false);
    setPlanNameError(false);
    setConditionAttributeError(false);

    // The backend recomputes condition.is_condition_attributes_approved from
    // every required package type whenever a plan's approval changes; the
    // CONDITIONSDETAIL invalidation inside usePatchManagementPlan refreshes it
    // here, so no local recompute is needed.
    await handleUpdatePlan({ is_approved: !currentApproval });
  };

  const handleSave = async (updatedAttribute: IndependentAttributeModel) => {
    const updatedPlans = (condition.condition_attributes?.management_plans || []).map((plan) => {
      if (plan.id === attributes.id) {
        return {
          ...plan,
          attributes: plan.attributes.map((attr) =>
            attr.id === updatedAttribute.id ? updatedAttribute : attr
          ),
        };
      }
      return plan;
    });
  
    const updatedConditionAttributes = {
      independent_attributes: condition.condition_attributes?.independent_attributes || [],
      management_plans: updatedPlans,
      iem_terms: condition.condition_attributes?.iem_terms || [],
    };
  
    setCondition((prev) => ({
      ...prev,
      condition_attributes: updatedConditionAttributes,
    }));
  
    await updateAttributes({
      requires_management_plan: true,
      condition_attribute: updatedConditionAttributes,
    });
  };
  
  return (
    <Grid
        container
        sx={{
            border: `1px solid ${BCDesignTokens.surfaceColorBorderDefault}`,
            borderRadius: 1,
            marginBottom: "20px",
        }}
    >
      <Accordion expanded={expanded} onChange={() => setExpanded(!expanded)}>
        <AccordionSummary
          expandIcon={<ExpandMoreIcon />}
          sx={{ flexDirection: "row-reverse", justifyContent: "start", gap: 1 }}
        >
            <Box display="flex" flexDirection="row" alignItems="center" width="100%">
              <Box display="flex" flexDirection="column" width="76%">
                  <Typography>Management Plan</Typography>

                  {editMode && expanded ? (
                      <Box>
                        <Box display="flex" flexDirection="row" alignItems="stretch" gap={1}>
                          <TextField
                              variant="outlined"
                              fullWidth
                              value={planName}
                              placeholder="Enter Management Plan name"
                              error={planNameError}
                              onChange={(e) => {
                                setPlanName(e.target.value);
                                if (planNameError && e.target.value.trim() !== "") {
                                  setPlanNameError(false);
                                }
                              }}
                              onClick={(e) => e.stopPropagation()}
                              onFocus={(e) => e.stopPropagation()}
                              sx={{
                              // epic.theme gives every FormControl a 1.5rem bottom margin,
                              // which pushes the error message too far below the field.
                              marginBottom: 0,
                              "& .MuiOutlinedInput-root": {
                                  borderRadius: "4px",
                                  height: "40px",
                              },
                              }}
                          />
                          {isUpdating ? (
                              <CircularProgress size={20} color="inherit" sx={{ mr: 1 }} />
                          ) : (
                              <Button
                                  variant="contained"
                                  size="medium"
                                  onClick={handleSavePlanName}
                                  sx={{
                                      minWidth: "100px",
                                      borderRadius: "4px",
                                      backgroundColor: BCDesignTokens.surfaceColorBackgroundLightGray,
                                      color: "black",
                                      '&:hover': {
                                          backgroundColor: BCDesignTokens.surfaceColorBorderDefault,
                                      },
                                      height: "40px",
                                      padding: "0 12px",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      whiteSpace: "nowrap",
                                  }}
                              >
                                  <SaveAltIcon sx={{ color: "#255A90", mr: 1 }} fontSize="small" />
                                  <Box sx={{ color: "#255A90", fontWeight: "bold" }}>Save</Box>
                              </Button>
                          )}
                          </Box>
                          <ErrorMessage
                            visible={planNameError}
                            message="Please enter a Management Plan name."
                          />
                      </Box>
                  ) : (
                  <Box display="flex" alignItems="center" gap={1}>
                      <Typography fontWeight="bold">{planName || title}</Typography>
                      {canManage && expanded && !attributes.is_approved && (
                      <Button
                          variant="contained"
                          size="small"
                          onClick={(e) => {
                              e.stopPropagation(); // Prevent accordion toggle
                              e.preventDefault();
                              setEditMode(true);
                              setIsEditingPlanName(true);
                          }}
                          sx={{
                          height: "28px",
                          backgroundColor: BCDesignTokens.surfaceColorBackgroundLightGray,
                          color: "black",
                          '&:hover': {
                              backgroundColor: BCDesignTokens.surfaceColorBorderDefault,
                          },
                          }}
                      >
                          <EditIcon size={20} color="#255A90" />
                          <Box sx={{ color: "#255A90", fontWeight: "bold" }}>Edit</Box>
                      </Button>
                      )}
                  </Box>
                  )}
              </Box>
            </Box>

            <Box display="flex" flexDirection="column" width="20%" marginTop="12px" alignItems="flex-end">
              <Chip
                label={
                  !attributeHasData
                    ? "Data Entry Required"
                    : attributes.is_approved
                    ? "Confirmed"
                    : "Awaiting Confirmation"
                }
                sx={{
                  height: "24px",
                  padding: "2px 8px",
                  alignItems: "center",
                  gap: "8px",
                  justifyContent: "center",
                  "& .MuiChip-label": { px: 0 },
                  background: !attributeHasData
                    ? "var(--support-surfaceColor-danger, #F4E1E2)"
                    : attributes.is_approved
                    ? "var(--support-surfaceColor-success, #F6FFF8)"
                    : "var(--support-surfaceColor-warning, #FEF1D8)",
                  border: !attributeHasData
                    ? "1px solid var(--support-borderColor-danger, #CE3E39)"
                    : attributes.is_approved
                    ? "1px solid var(--support-borderColor-success, #42814A)"
                    : "1px solid var(--support-borderColor-warning, #F8BB47)",
                  color: "#2D2D2D",
                  fontFamily: '"BC Sans"',
                  fontWeight: 400,
                  fontSize: "12px",
                  lineHeight: "18px",
                  borderRadius: "2px",
                }}
              />
            </Box>
            <Box
              display="flex"
              flexDirection="column"
              width="4%"
              marginTop="8px"
              alignItems="flex-end"
            >
              {canManage && !attributes.is_approved && (
                <Tooltip title="Delete Management Plan">
                  <IconButton
                    onClick={(e) => {
                      e.stopPropagation(); // Prevent accordion toggle
                      setIsDeleteModalOpen(true);
                    }}
                    size="small"
                  >
                    <DeleteIcon size={20} />
                  </IconButton>
                </Tooltip>
              )}
            </Box>
        </AccordionSummary>

        <AccordionDetails>
          <TableContainer component={Box} sx={{ borderRadius: "4px", overflow: "auto" }}>
            <Table sx={{ tableLayout: "fixed" }}>
              <TableHead
                sx={{
                  ".MuiTableCell-root": {
                    p: BCDesignTokens.layoutPaddingXsmall,
                    backgroundColor: BCDesignTokens.themeGray30,
                    fontSize: "14px",
                    fontWeight: "bold",
                  },
                  borderBottom: "5px solid white",
                }}
              >
                <TableRow>
                  <TableCell align="left" sx={{ width: "30%" }}>Condition</TableCell>
                  <TableCell align="left" sx={{ width: "60%" }}>Attribute</TableCell>
                  <TableCell align="left" sx={{ width: "10%" }}>Actions</TableCell>
                </TableRow>
              </TableHead>

              <TableBody
                sx={{
                  ".MuiTableCell-root": {
                    p: BCDesignTokens.layoutPaddingXsmall,
                    backgroundColor: BCDesignTokens.themeGray10,
                    fontSize: "14px",
                  },
                }}
              >
                {attributes.attributes?.map((attr: IndependentAttributeModel) => (
                  <ConditionAttributeRow
                    key={attr.id}
                    conditionAttributeItem={attr}
                    onSave={handleSave}
                    onDelete={handleDeleteAttribute}
                    is_approved={attributes.is_approved}
                    onEditModeChange={(isEditing) => {
                        setIsAnyRowEditing(isEditing);
                    }}
                    isManagementRequired={isManagementRequired}
                    isConsultationRequired={isConsultationRequired}
                    isIEMRequired={isIEMRequired}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <ErrorMessage
            visible={conditionAttributeError}
            message="Please complete all the required attribute fields before confirming the Management Plan Attributes."
          />

          <Stack sx={{ mt: 2 }} direction={"row"} justifyContent="space-between" alignItems="flex-end">
            <Box>
              {canManage && !attributes.is_approved && attributesData && attributesData.length > 0 && (
                <Button
                  variant="contained"
                  color="secondary"
                  size="small"
                  sx={{
                    padding: "4px 8px",
                    borderRadius: "4px",
                    color: BCDesignTokens.themeGray100,
                  }}
                  onClick={handleAddConditionAttribute}
                >
                  <AddIcon fontSize="small" /> Add Condition Attribute
                </Button>
              )}
            </Box>

            {canManage && origin !== 'create' && (
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                <ApproveButton
                  isApproved={attributes.is_approved}
                  isAnyRowEditing={isAnyRowEditing}
                  showEditingError={showEditingError}
                  isEditingPlanName={isEditingPlanName}
                  onApprove={handleApprovePlan}
                  label={
                    attributes.is_approved
                      ? "Un-confirm Management Plan Attributes"
                      : "Confirm Management Plan Attributes"
                  }
                />
              </Box>
            )}
          </Stack>

          {!isAttributesLoading && (
            <AttributeModal
              open={isAddModalOpen}
              onClose={handleCloseAddModal}
              attributes={attributesData || []}
              selectedAttribute={selectedAttribute}
              onSelectAttribute={setSelectedAttribute}
              isLoading={isAttributesLoading}
              renderEditableField={renderAddEditableField}
              confirmDisabled={
                !attributeValue &&
                chips.length === 0 &&
                milestones.length === 0 &&
                submissionMilestones.length === 0 &&
                otherValue === ""
              }
              onConfirm={handleAttributeSelection}
            />
          )}
        </AccordionDetails>
      </Accordion>

      <DeleteConfirmationModal
        open={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => {
          onDelete?.(attributes.id);
          setIsDeleteModalOpen(false);
        }}
        description={
          hasLinkedReport
            ? "This Management Plan has associated Reports. Deleting it will also permanently delete all linked Reports and their submission requirements.<br/><br/>Are you sure you wish to proceed?"
            : undefined
        }
      />
    </Grid>
  );
};

export default ManagementPlanAccordion;
