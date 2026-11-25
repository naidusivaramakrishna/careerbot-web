"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { toast } from "sonner";
import { getEducation, updateEducation, deleteEducation, Education } from "../../userApi";
import { addEducationItem } from "../../_utils/autoFillHelper";
import EducationList from "./EducationList";
import EducationForm from "./EducationForm";
import { EducationSectionProps, ValidationError } from "../../_types/education-types";
import { useProfileContext } from "../../context/ProfileContext";
import { useDashboardRefresh } from "@/modules/foundation/dashboard-refresh/doors/dashboardRefresh";
import ConfirmDeleteModal from "../ConfirmDeleteModal";
import Modal from "@/modules/foundation/ui/doors/Modal";
import EducationEmptyState from "./EducationEmptyState";
interface EducationSectionPropsWithAutoFill extends EducationSectionProps {
    isAutoFill?: boolean; // Flag to indicate if data is from resume/LinkedIn import
}

export default function EducationSection({
    tempProfile,
    setTempProfile,
    isAutoFill = false,
}: EducationSectionPropsWithAutoFill) {
    const { setProfileData } = useProfileContext(); //  Get setProfileData from context
    const refreshDashboard = useDashboardRefresh();
    const [editingIndex, setEditingIndex] = useState<number | null>(0);
    const [educationForm, setEducationForm] = useState<Partial<Education>>({});
    const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);
    const [loading, setLoading] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{
        id?: string;
        index?: number;
    } | null>(null);

    const hasExistingData = useRef((tempProfile.education?.length ?? 0) > 0);

    useEffect(() => {
        if (hasExistingData.current) {
            setEditingIndex(null);
            return;
        }
        const fetchEducation = async () => {
            try {
                setLoading(true);
                const data = await getEducation();
                setTempProfile((prev) => ({ ...prev, education: data }));
                setProfileData((prev) => ({ ...prev, education: data }));
                if (data.length > 0) setEditingIndex(null);
            } catch {
                toast.error("Failed to load education details.");
            } finally {
                setLoading(false);
            }
        };
        fetchEducation();
    }, []); // safe: hasExistingData is a ref, setters are stable

    const handleSave = async () => {
        try {
            setLoading(true);
            setValidationErrors([]);

            const updatedList = [...(tempProfile.education || [])];

            if (editingIndex !== null) {
                const existing = updatedList[editingIndex];
                if (existing?.id) {
                    const updated = await updateEducation(existing.id, educationForm);
                    updatedList[editingIndex] = updated;
                    toast.success("Education updated");
                }
            } else {
                // Use auto-fill endpoint for resume/LinkedIn import, regular endpoint for manual entry
                const newEdu = await addEducationItem(educationForm, isAutoFill);
                updatedList.push(newEdu);
                toast.success("Education added");
            }

            setTempProfile((prev) => ({ ...prev, education: updatedList }));
            setProfileData((prev) => ({ ...prev, education: updatedList }));

            // Refresh dashboard with delay to prevent multiple toast notifications
            setTimeout(() => {
                refreshDashboard();
            }, 300);

            setIsModalOpen(false);
            setEducationForm({});
        } catch (err: unknown) {
            const error = err as { response?: { data?: { error?: { details?: { validation_errors?: ValidationError[] }, message?: string } } } } | null;
            if (error?.response?.data?.error?.details?.validation_errors) {
                setValidationErrors(error.response.data.error.details.validation_errors);
            } else {
                const errorMessage = error?.response?.data?.error?.message || '';
                const errors: ValidationError[] = [];
                const msg = errorMessage.toLowerCase();

                if (msg.includes('institution') || msg.includes('school') || msg.includes('college')) {
                    errors.push({ field: 'institution', message: errorMessage });
                } else if (msg.includes('degree')) {
                    errors.push({ field: 'degree', message: errorMessage });
                } else if (msg.includes('stream') || msg.includes('field of study')) {
                    errors.push({ field: 'stream', message: errorMessage });
                } else if (msg.includes('cgpa') || msg.includes('gpa')) {
                    errors.push({ field: 'cgpa', message: errorMessage });
                } else if (msg.includes('start date') || msg.includes('start_date')) {
                    const startMsg = msg.includes('yyyy-mm-dd') || msg.includes('valid date in')
                        ? 'Please select a valid start date'
                        : errorMessage;
                    errors.push({ field: 'start_date', message: startMsg });
                } else if (msg.includes('end date') || msg.includes('end_date')) {
                    const endMsg = msg.includes('yyyy-mm-dd') || msg.includes('valid date in')
                        ? 'Please select a valid end date'
                        : errorMessage;
                    errors.push({ field: 'end_date', message: endMsg });
                }

                if (errors.length > 0) {
                    setValidationErrors(errors);
                } else {
                    toast.error(errorMessage || "Error saving education");
                }
            }
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id?: string, index?: number) => {
        try {
            setLoading(true);
            if (id) await deleteEducation(id);
            const updated = [...(tempProfile.education || [])];
            updated.splice(index!, 1);

            // ✅ Update both local and context state using functional updates
            setTempProfile((prev) => ({ ...prev, education: updated }));
            setProfileData((prev) => ({ ...prev, education: updated }));

            // Refresh dashboard with delay to prevent multiple toast notifications
            setTimeout(() => {
                refreshDashboard();
            }, 300);

            toast.success("Education deleted");
            if (updated.length === 0) setEditingIndex(0);
        } catch {
            toast.error("Failed to delete education");
        } finally {
            setLoading(false);
        }
    };

    const openAddModal = useCallback(() => {
        setEducationForm({});
        setEditingIndex(null);
        setValidationErrors([]); // Clear validation errors when opening add modal
        setIsModalOpen(true);
    }, []);

    const openEditModal = useCallback((exp: Partial<Education>, index: number) => {
        setEducationForm(exp);
        setEditingIndex(index);
        setValidationErrors([]); // Clear validation errors when opening edit modal
        setIsModalOpen(true);
    }, []);

    const openDeleteModal = useCallback((id?: string, index?: number) => {
        setDeleteTarget({ id, index });
    }, []);

    const modalTitle =
        editingIndex === null ? "Add Education" : "Edit Education";
    return (
        <div>
            {/* EMPTY STATE */}
            {!tempProfile.education?.length ? (
                <EducationEmptyState onAdd={openAddModal} />
            ) : (
                <>
                    <EducationList
                        educationList={tempProfile.education}
                        onEdit={openEditModal}
                        onDelete={openDeleteModal}
                        onAdd={openAddModal}
                    />
                </>
            )}

            {/* MODAL */}
            <div className="">
                <Modal
                    open={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    title={modalTitle}
                >
                    <EducationForm
                        educationForm={educationForm}
                        setEducationForm={setEducationForm}
                        onSave={handleSave}
                        onCancel={() => setIsModalOpen(false)}
                        loading={loading}
                        validationErrors={validationErrors}
                    />
                </Modal>
            </div>
            <ConfirmDeleteModal
                open={!!deleteTarget}
                loading={loading}
                onCancel={() => setDeleteTarget(null)}
                onConfirm={async () => {
                    if (!deleteTarget) return;
                    await handleDelete(deleteTarget.id, deleteTarget.index);
                    setDeleteTarget(null);
                }}
                title="Delete Education"
                description="Are you sure you want to delete this education? This action cannot be undone."
            />
        </div>
    );
}
