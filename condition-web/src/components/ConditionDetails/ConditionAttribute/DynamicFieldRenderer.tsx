import React, { useEffect, useRef, useState } from "react";
import {
    Box,
    Checkbox,
    IconButton,
    InputAdornment,
    ListItemText,
    MenuItem,
    Select,
    Stack,
    TextField,
    Typography,
    Chip
} from "@mui/material";
import { SelectChangeEvent } from "@mui/material/Select";
import { CONDITION_KEYS, SELECT_OPTIONS, TIME_UNITS, TIME_VALUES } from "./Constants";
import ChipInput from "../../Shared/Chips/ChipInput";
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import { createTheme, ThemeProvider } from "@mui/material/styles";

const NO_DIRECTION = "__none__";

type DynamicFieldRendererProps = {
    editMode: boolean;
    attributeData: {
      key: string;
      value: string;
      setValue: (value: string) => void;
    };
    chipsData: {
      chips: string[];
      setChips: (value: string[]) => void;
      chipInput?: string;
      setChipInput?: (value: string) => void;
    };
    submissionMilestonesData: {
        submissionMilestones: string[];
        setSubmissionMilestones: (value: string[]) => void;
    };
    milestonesData: {
      milestones: string[];
      setMilestones: (value: string[]) => void;
    };
    otherData: {
        otherValue: string;
        setOtherValue: (value: string) => void;
    };
    options?: { label: string; value: string }[];
  };

const DynamicFieldRenderer: React.FC<DynamicFieldRendererProps> = ({
    editMode,
    options,
    attributeData,
    chipsData,
    submissionMilestonesData,
    milestonesData,
    otherData,
}) => {
    const [timeUnit, setTimeUnit] = useState<string>("");
    const [timeValue, setTimeValue] = useState<string>("");
    const [timeDirection, setTimeDirection] = useState("");
    const [customTimeValue, setCustomTimeValue] = useState<string>("");
    const [error, setError] = useState(false);
    const [showCustomSubmissionInput, setShowCustomSubmissionInput] = useState(false);
    const [showCustomInput, setShowCustomInput] = useState(false);
    const [customSubmissionMilestone, setCustomSubmissionMilestone] = useState("");
    const [customMilestone, setCustomMilestone] = useState("");
    const [dynamicSubmissionWidth, setDynamicSubmissionWidth] = useState<number>(100);
    const [dynamicWidth, setDynamicWidth] = useState<number>(100);
    const textRef = useRef<HTMLDivElement>(null);
    const lastEmittedTimeRef = useRef<string | null>(null);

    useEffect(() => {
        if (textRef.current) {
            const totalLength = submissionMilestonesData.submissionMilestones.join(", ");
            const canvas = document.createElement("canvas");
            const context = canvas.getContext("2d");
            if (context) {
                const textWidth = context.measureText(totalLength).width;
                setDynamicSubmissionWidth(Math.max(textWidth + 180, 200));
            }
        }
    }, [submissionMilestonesData]);

    useEffect(() => {
        if (textRef.current) {
            const totalLength = milestonesData.milestones.join(", ");
            const canvas = document.createElement("canvas");
            const context = canvas.getContext("2d");
            if (context) {
                const textWidth = context.measureText(totalLength).width;
                setDynamicWidth(Math.max(textWidth + 180, 200));
            }
        }
    }, [milestonesData]);

    const theme = createTheme({
        typography: {
            fontFamily: 'BC Sans',
        },
        components: {
          MuiSelect: {
            styleOverrides: {
              root: {
                "&.Mui-disabled": {
                  backgroundColor: "#EDEBE9",
                },
              },
            },
          },
          MuiOutlinedInput: {
            styleOverrides: {
              input: {
                "&.Mui-disabled": {
                  color: "#9F9D9C !important",
                },
              },
            },
          },
        },
    });

    useEffect(() => {
        if (attributeData.key !== CONDITION_KEYS.TIME_ASSOCIATED_WITH_SUBMISSION_MILESTONE) return;
        const value = attributeData.value?.trim();
        if (!value) return;
        if (value === lastEmittedTimeRef.current) return;

        if (value === "N/A") {
            setTimeUnit("N/A");
            setTimeValue("na");
            return;
        }

        // Direction is optional, so both "60 Days Before" and "60 Days" are valid.
        const match = new RegExp(/^(.+?) (Days|Month\(s\)|Year\(s\))(?: (After|Before|Prior to))?$/).exec(value);
        if (match) {
            const [, parsedValue, parsedUnit, parsedDirection] = match;
            setTimeUnit(parsedUnit);
            setTimeDirection(parsedDirection ?? "");

            const predefinedValues = TIME_VALUES[parsedUnit as keyof typeof TIME_VALUES]?.map((opt) => opt.value) || [];
            if (predefinedValues.includes(parsedValue)) {
                setTimeValue(parsedValue);
            } else {
                setTimeValue("Other");
                setCustomTimeValue(parsedValue);
            }
        } else {
            const allUnits = Object.keys(TIME_VALUES) as (keyof typeof TIME_VALUES)[];
            const isPredefined = allUnits.some((unit) =>
                TIME_VALUES[unit].some((opt) => opt.value === value)
            );
            if (isPredefined) {
                setTimeValue(value);
            } else {
                setTimeValue("Other");
                setCustomTimeValue(value);
            }
        }
    }, [attributeData.key, attributeData.value]);

    const { setValue } = attributeData;
    useEffect(() => {
        if (attributeData.key !== CONDITION_KEYS.TIME_ASSOCIATED_WITH_SUBMISSION_MILESTONE) return;
        if (!timeUnit) return;

        let next: string;
        if (timeUnit === "N/A") {
            next = "N/A";
        } else {
            // Time Unit + Time Value is enough to save; Direction is optional.
            const value = timeValue === "Other" ? customTimeValue.trim() : timeValue;
            // Emit "" while the Time Value is incomplete so a stale value is never saved.
            next = !value
                ? ""
                : timeDirection
                ? `${value} ${timeUnit} ${timeDirection}`
                : `${value} ${timeUnit}`;
        }
        lastEmittedTimeRef.current = next;
        setValue(next);
    }, [attributeData.key, timeValue, timeUnit, timeDirection, customTimeValue, setValue]);

    const handleTimeUnitChange = (e: SelectChangeEvent<string>) => {
        const selectedUnit = e.target.value;
        if (selectedUnit === timeUnit) return;
        setTimeUnit(selectedUnit);

        // The Time Value options differ per unit, so clear the previous selection.
        setCustomTimeValue("");
        if (selectedUnit === "N/A") {
            setTimeValue("na");
            setTimeDirection("");
        } else {
            setTimeValue("");
        }
    };

    const handleTimeDirectionChange = (e: SelectChangeEvent<string>) => {
        const selected = e.target.value;
        setTimeDirection(selected === NO_DIRECTION ? "" : selected);
    };

    const timeFieldSx = {
        fontSize: "inherit",
        lineHeight: "inherit",
        width: editMode ? "30%" : "100%",
        "& .MuiSelect-select": {
            padding: "8px",
        },
        marginBottom: "10px",
    };

    if (attributeData.key === CONDITION_KEYS.TIME_ASSOCIATED_WITH_SUBMISSION_MILESTONE) {
        return (
            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                }}
            >
                {/* Always three fields: Time Unit, Time Value, Direction. */}
                <Select
                    value={timeUnit}
                    onChange={handleTimeUnitChange}
                    displayEmpty
                    fullWidth
                    sx={timeFieldSx}
                >
                    <MenuItem value="" disabled sx={{ fontFamily: 'BC Sans' }}>
                        Select Time Unit
                    </MenuItem>
                    {TIME_UNITS.map((option) => (
                        <MenuItem key={option.value} value={option.label}>
                            {option.label}
                        </MenuItem>
                    ))}
                </Select>
                {timeValue === "Other" ? (
                    // "Other" swaps the Time Value dropdown for a text box in the same
                    // spot; the button returns to the list of values.
                    <TextField
                        value={customTimeValue}
                        onChange={(e) => setCustomTimeValue(e.target.value)}
                        placeholder="Please specify"
                        size="small"
                        fullWidth
                        autoFocus
                        sx={{
                            flex: "0 0 auto",
                            width: editMode ? "30%" : "100%",
                            marginBottom: "10px",
                        }}
                        InputProps={{
                            endAdornment: (
                                <InputAdornment position="end">
                                    <IconButton
                                        size="small"
                                        aria-label="Choose from list"
                                        title="Choose from list"
                                        onClick={() => {
                                            setTimeValue("");
                                            setCustomTimeValue("");
                                        }}
                                    >
                                        <CloseIcon fontSize="small" />
                                    </IconButton>
                                </InputAdornment>
                            ),
                        }}
                    />
                ) : (
                    <ThemeProvider theme={theme}>
                        <Select
                            value={timeValue}
                            onChange={(e) => setTimeValue(e.target.value)}
                            displayEmpty
                            fullWidth
                            disabled={!timeUnit || timeUnit === "N/A"}
                            sx={timeFieldSx}
                        >
                            <MenuItem value="" disabled sx={{ fontFamily: 'BC Sans' }}>
                                Select Time Value
                            </MenuItem>
                            {/* Legacy values saved without a unit (e.g. just "60"). */}
                            {timeValue && !timeUnit && (
                                <MenuItem key="partial" value={timeValue}>{timeValue}</MenuItem>
                            )}
                            {timeUnit === "N/A" ? (
                                <MenuItem key="na" value="na">
                                    N/A
                                </MenuItem>
                            ) : (
                                TIME_VALUES[timeUnit as keyof typeof TIME_VALUES]?.map((option) => (
                                    <MenuItem key={option.value} value={option.value}>
                                        {option.label}
                                    </MenuItem>
                                ))
                            )}
                        </Select>
                    </ThemeProvider>
                )}
                <ThemeProvider theme={theme}>
                    <Select
                        value={timeDirection}
                        onChange={handleTimeDirectionChange}
                        displayEmpty
                        fullWidth
                        disabled={!timeUnit || timeUnit === "N/A"}
                        sx={timeFieldSx}
                    >
                        <MenuItem value="" disabled sx={{ fontFamily: 'BC Sans' }}>
                            Select Direction (optional)
                        </MenuItem>
                        <MenuItem value={NO_DIRECTION}>
                            <em>None</em>
                        </MenuItem>
                        <MenuItem value="After">After</MenuItem>
                        <MenuItem value="Before">Before</MenuItem>
                        <MenuItem value="Prior to">Prior to</MenuItem>
                    </Select>
                </ThemeProvider>
            </Box>
        );
    }

    if (attributeData.key === CONDITION_KEYS.PARTIES_REQUIRED) {
        return (
            <ChipInput
                chips={chipsData.chips}
                setChips={chipsData.setChips}
                placeholder="Add a party"
                inputWidth={editMode ? "30%" : "100%"}
                chipInput={chipsData.chipInput}
                setChipInput={chipsData.setChipInput}
            />
        );
    }

    if (attributeData.key === CONDITION_KEYS.MILESTONES_RELATED_TO_PLAN_SUBMISSION) {
        const submissionMilestoneOptions = SELECT_OPTIONS[CONDITION_KEYS.MILESTONES_RELATED_TO_PLAN_SUBMISSION];
    
        const handleAddCustomSubmissionMilestone = () => {
            if (customSubmissionMilestone.trim()) {
              submissionMilestonesData.setSubmissionMilestones(
                [...submissionMilestonesData.submissionMilestones, customSubmissionMilestone]);
              setCustomSubmissionMilestone(""); // Clear the input field
              setShowCustomSubmissionInput(false); // Hide the custom input field
            }
        };
      
        const handleDeleteChip = (chipToDelete: string) => {
          submissionMilestonesData.setSubmissionMilestones(
            submissionMilestonesData.submissionMilestones.filter((chip) => chip !== chipToDelete)
          );
        };
      
        return (
          <>
            {/* Chips above the select */}
            <Box
                sx={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 1,
                    mb: 1,
                    width: editMode ? `${dynamicSubmissionWidth}px` : "100%",
                    minWidth: "30%",
                }}
            >
              {submissionMilestonesData?.submissionMilestones?.map((value) => {
                const optionLabel =
                  submissionMilestoneOptions.find((opt) => opt.value === value)?.label || value;
      
                return (
                    <Chip
                        key={value}
                        label={optionLabel}
                        onDelete={() => handleDeleteChip(value)}
                        sx={{
                        bgcolor: theme.palette.grey[300],
                        fontWeight: 500,
                        fontSize: "14px",
                        borderColor: theme.palette.grey[300],
                        color: 'black',
                    }}
                  />
                );
              })}
            </Box>
            <Select
              multiple
              displayEmpty
              value={
                Array.isArray(submissionMilestonesData.submissionMilestones)
                  ? submissionMilestonesData.submissionMilestones
                  : []
              }
              onChange={(e) =>
                submissionMilestonesData.setSubmissionMilestones(e.target.value as string[])
              }
              renderValue={() => " "} // suppress built-in render to avoid duplicated chips
              fullWidth
              sx={{
                  fontSize: "inherit",
                  lineHeight: "inherit",
                  width: editMode ? `${dynamicSubmissionWidth}px` : "100%",
                  minWidth: "30%",
                  "& .MuiSelect-select": {
                      padding: "8px",
                  },
                  marginBottom: "10px",
              }}
            >
              {submissionMilestoneOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  <Checkbox
                    checked={
                      Array.isArray(submissionMilestonesData.submissionMilestones) &&
                      submissionMilestonesData.submissionMilestones.includes(option.value)
                    }
                  />
                  <ListItemText primary={option.label} />
                </MenuItem>
              ))}
            </Select>

            <Typography
              variant="body2"
              color="primary"
              onClick={() => setShowCustomSubmissionInput(true)}
              sx={{
                marginTop: "8px",
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              + Other Milestone
            </Typography>

            {showCustomSubmissionInput && (
              <Box sx={{ marginTop: "8px", display: "flex", alignItems: "center", gap: "8px" }}>
                <TextField
                  value={customSubmissionMilestone}
                  onChange={(e) => setCustomSubmissionMilestone(e.target.value)}
                  placeholder="Enter custom milestone"
                  size="small"
                  fullWidth
                  sx={{
                    flex: "0 0 auto",
                    width: editMode ? "30%" : "100%",
                  }}
                  InputProps={{
                    endAdornment: customSubmissionMilestone ? (
                      <InputAdornment position="end" sx={{ marginRight: "-5px" }}>
                        <IconButton
                          onClick={handleAddCustomSubmissionMilestone}
                          sx={{
                            padding: 0,
                            borderRadius: "50%",
                            backgroundColor: "green",
                            color: "white",
                            "&:hover": { backgroundColor: "darkgreen" },
                          }}
                        >
                          <AddIcon sx={{ fontSize: "20px" }} />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  }}
                />
              </Box>
            )}
          </>
        );
    }

    if (attributeData.key === CONDITION_KEYS.MILESTONES_RELATED_TO_PLAN_IMPLEMENTATION) {
        const milestoneOptions = SELECT_OPTIONS[CONDITION_KEYS.MILESTONES_RELATED_TO_PLAN_IMPLEMENTATION];
    
        const handleAddCustomMilestone = () => {
            if (customMilestone.trim()) {
              milestonesData.setMilestones([...milestonesData.milestones, customMilestone]);
              setCustomMilestone(""); // Clear the input field
              setShowCustomInput(false); // Hide the custom input field
            }
        };
      
        const handleDeleteChip = (chipToDelete: string) => {
          milestonesData.setMilestones(
            milestonesData.milestones.filter((chip) => chip !== chipToDelete)
          );
        };
      
        return (
          <>
            {/* Chips above the select */}
            <Box
                sx={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 1,
                    mb: 1,
                    width: editMode ? `${dynamicWidth}px` : "100%",
                    minWidth: "30%",
                }}
            >
              {milestonesData?.milestones?.map((value) => {
                const optionLabel =
                  milestoneOptions.find((opt) => opt.value === value)?.label || value;
      
                return (
                    <Chip
                        key={value}
                        label={optionLabel}
                        onDelete={() => handleDeleteChip(value)}
                        sx={{
                        bgcolor: theme.palette.grey[300],
                        fontWeight: 500,
                        fontSize: "14px",
                        borderColor: theme.palette.grey[300],
                        color: 'black',
                    }}
                  />
                );
              })}
            </Box>
            <Select
              multiple
              displayEmpty
              value={
                Array.isArray(milestonesData.milestones)
                  ? milestonesData.milestones
                  : []
              }
              onChange={(e) =>
                milestonesData.setMilestones(e.target.value as string[])
              }
              renderValue={() => " "} // suppress built-in render to avoid duplicated chips
              fullWidth
              sx={{
                  fontSize: "inherit",
                  lineHeight: "inherit",
                  width: editMode ? `${dynamicWidth}px` : "100%",
                  minWidth: "30%",
                  "& .MuiSelect-select": {
                      padding: "8px",
                  },
                  marginBottom: "10px",
              }}
            >
              {milestoneOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  <Checkbox
                    checked={
                      Array.isArray(milestonesData.milestones) &&
                      milestonesData.milestones.includes(option.value)
                    }
                  />
                  <ListItemText primary={option.label} />
                </MenuItem>
              ))}
            </Select>

            <Typography
              variant="body2"
              color="primary"
              onClick={() => setShowCustomInput(true)}
              sx={{
                marginTop: "8px",
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              + Other Phase
            </Typography>

            {showCustomInput && (
              <Box sx={{ marginTop: "8px", display: "flex", alignItems: "center", gap: "8px" }}>
                <TextField
                  value={customMilestone}
                  onChange={(e) => setCustomMilestone(e.target.value)}
                  placeholder="Enter custom phase"
                  size="small"
                  fullWidth
                  sx={{
                    flex: "0 0 auto",
                    width: editMode ? "30%" : "100%",
                  }}
                  InputProps={{
                    endAdornment: customMilestone ? (
                      <InputAdornment position="end" sx={{ marginRight: "-5px" }}>
                        <IconButton
                          onClick={handleAddCustomMilestone}
                          sx={{
                            padding: 0,
                            borderRadius: "50%",
                            backgroundColor: "green",
                            color: "white",
                            "&:hover": { backgroundColor: "darkgreen" },
                          }}
                        >
                          <AddIcon sx={{ fontSize: "20px" }} />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  }}
                />
              </Box>
            )}
          </>
        );
    }

    if (options) {
        return (
            <Stack direction="column">
                <Select
                    value={attributeData.value}
                    onChange={(e) => attributeData.setValue(e.target.value)}
                    fullWidth
                    sx={{
                        fontSize: "inherit",
                        lineHeight: "inherit",
                        width: editMode ? "30%" : "100%",
                        "& .MuiSelect-select": {
                        padding: "8px",
                        },
                    }}
                >
                    {options.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                        {option.label}
                    </MenuItem>
                    ))}
                </Select>
                {attributeData.value === "Other" && (
                    <TextField
                        value={otherData.otherValue}
                        onChange={(e) => {
                            const value = e.target.value;
                            otherData.setOtherValue(value);
                            setError(value.trim() === "");
                        }}
                        size="small"
                        onBlur={() => {
                            if (!otherData.otherValue.trim()) {
                                setError(true);
                            }
                        }}
                        placeholder="Please specify"
                        fullWidth
                        error={error}
                        sx={{
                            width: editMode ? "30%" : "100%",
                            marginTop: "8px",
                            "& .MuiInputBase-root": {
                                padding: "0 0px",
                                fontSize: "inherit",
                                lineHeight: "inherit",
                            },
                            "& .MuiOutlinedInput-notchedOutline": {
                                border: error ? "1px solid red" : "none",
                            },
                            height: "1.5em",
                        }}
                    />
                )}
            </Stack>
        );
    }

    return (
        <TextField
            value={attributeData.value || ""}
            onChange={(e) => attributeData.setValue(e.target.value)}
            fullWidth
            size="small"
            placeholder="Please specify"
            sx={{
                flex: "0 0 auto",
                width: editMode ? "30%" : "100%",
                "& .MuiInputBase-root": {
                  fontSize: "inherit",
                  lineHeight: "inherit",
                },
                "& .MuiOutlinedInput-notchedOutline": {
                  border: "none",
                },
                height: "1.5em",
            }}
        />
    );
};

export default DynamicFieldRenderer;
