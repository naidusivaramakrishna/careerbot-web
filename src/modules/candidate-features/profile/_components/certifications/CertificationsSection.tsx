"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { toast } from "sonner";
import { deleteCertification, Certification, getCertification, updateCertification } from "../../userApi";
import { addCertificationItem } from "../../_utils/autoFillHelper";
import { CertificationSectionProps, ValidationError } from "../../_types/certification-types";
import CertificationForm from "./CertificationForm";
import CertificationList from "./CertificationList";
import ConfirmDeleteModal from "../ConfirmDeleteModal";
import Modal from "@/modules/foundation/ui/doors/Modal";
import CertificationEmptyState from "./CertificationEmptyState";
import { useProfileContext } from "../../context/ProfileContext";
import { useDashboardRefresh } from "@/modules/foundation/dashboard-refresh/doors/dashboardRefresh";

interface CertificationsSectionProps extends CertificationSectionProps {
    isAutoFill?: boolean; // Flag to indicate if data is from resume/LinkedIn import
}

export default function CertificationsSection({
    tempProfile,
    setTempProfile,
    isAutoFill = false,
}: CertificationsSectionProps) {
    const { setProfileData } = useProfileContext(); //  Get setProfileData from context
    const refreshDashboard = useDashboardRefresh();
    const [editingIndex, setEditingIndex] = useState<number | null>(0);
    const [certificationForm, setCertificationForm] = useState<Partial<Certification>>({});
    const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);
    const [loading, setLoading] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{
        id?: string;
        index?: number;
    } | null>(null);

    const hasExistingData = useRef((tempProfile.certifications?.length ?? 0) > 0);

    useEffect(() => {
        if (hasExistingData.current) {
            setEditingIndex(null);
            return;
        }
        const fetchCertifications = async () => {
            try {
                setLoading(true);
                const data = await getCertification();
                setTempProfile((prev) => ({ ...prev, certifications: data }));
                setProfileData((prev) => ({ ...prev, certifications: data }));
                if (data.length > 0) setEditingIndex(null);
            } catch {
                toast.error("Failed to load certification details.");
            } finally {
                setLoading(false);
            }
        };
        fetchCertifications();
    }, []); // safe: hasExistingData is a ref, setters are stable

    const handleSave = async () => {
        try {
            setLoading(true);
            setValidationErrors([]);

            const updatedList = [...(tempProfile.certifications || [])];

            if (editingIndex !== null) {
                const existing = updatedList[editingIndex];
                if (existing?.id) {
                    const updated = await updateCertification(existing.id, certificationForm);
                    updatedList[editingIndex] = updated;
                    toast.success("Certification updated");
                }
            } else {
                // Use auto-fill endpoint for resume/LinkedIn import, regular endpoint for manual entry
                const newCert = await addCertificationItem(certificationForm, isAutoFill);
                updatedList.push(newCert);
                toast.success("Certification added");
            }

            setTempProfile((prev) => ({ ...prev, certifications: updatedList }));
            setProfileData((prev) => ({ ...prev, certifications: updatedList }));

            // Refresh dashboard with delay to prevent multiple toast notifications
            setTimeout(() => {
                refreshDashboard();
            }, 300);

            setIsModalOpen(false);
            setCertificationForm({});
        } catch (err: unknown) {
            const error = err as { response?: { data?: { error?: { details?: { validation_errors?: ValidationError[] }, message?: string } } } } | null;
            if (error?.response?.data?.error?.details?.validation_errors) {
                setValidationErrors(error.response.data.error.details.validation_errors);
            } else {
                const errorMessage = error?.response?.data?.error?.message || '';
                const errors: ValidationError[] = [];
                const msg = errorMessage.toLowerCase();

                if (msg.includes('certification name') || msg.includes('certification_name') || msg.includes('certification')) {
                    errors.push({ field: 'certification_name', message: errorMessage });
                } else if (msg.includes('issuer')) {
                    errors.push({ field: 'issuer', message: errorMessage });
                } else if (msg.includes('start date') || msg.includes('start_date') || msg.includes('issue date')) {
                    const startMsg = msg.includes('yyyy-mm-dd') || msg.includes('valid date in')
                        ? 'Please select a valid start date'
                        : errorMessage;
                    errors.push({ field: 'start_date', message: startMsg });
                } else if (msg.includes('end date') || msg.includes('end_date') || msg.includes('expiry')) {
                    const endMsg = msg.includes('yyyy-mm-dd') || msg.includes('valid date in')
                        ? 'Please select a valid end date'
                        : errorMessage;
                    errors.push({ field: 'end_date', message: endMsg });
                }

                if (errors.length > 0) {
                    setValidationErrors(errors);
                } else {
                    toast.error(errorMessage || "Error saving certification");
                }
            }
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id?: string, index?: number) => {
        try {
            setLoading(true);
            if (id) await deleteCertification(id);
            const updated = [...(tempProfile.certifications || [])];
            updated.splice(index!, 1);
            // ✅ Update both local and context state using functional updates
            setTempProfile((prev) => ({ ...prev, certifications: updated }));
            setProfileData((prev) => ({ ...prev, certifications: updated }));

            // Refresh dashboard with delay to prevent multiple toast notifications
            setTimeout(() => {
                refreshDashboard();
            }, 300);

            toast.success("Certification deleted");
            if (updated.length === 0) setEditingIndex(0);
        } catch {
            toast.error("Failed to delete certification");
        } finally {
            setLoading(false);
        }
    };

    const openAddModal = useCallback(() => {
        setCertificationForm({});
        setEditingIndex(null);
        setValidationErrors([]); // Clear validation errors when opening add modal
        setIsModalOpen(true);
    }, []);

    const openEditModal = useCallback((exp: Partial<Certification>, index: number) => {
        setCertificationForm(exp);
        setEditingIndex(index);
        setValidationErrors([]); // Clear validation errors when opening edit modal
        setIsModalOpen(true);
    }, []);

    const openDeleteModal = useCallback((id?: string, index?: number) => {
        setDeleteTarget({ id, index });
    }, []);

    const modalTitle =
        editingIndex === null ? "Add Certification" : "Edit Certification";

    return (
        <div>
            {/* EMPTY STATE */}
            {!tempProfile.certifications?.length ? (
                <CertificationEmptyState onAdd={openAddModal} />
            ) : (
                <>
                    <CertificationList
                        certificationList={tempProfile.certifications}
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
                    <CertificationForm
                        certificationForm={certificationForm}
                        setCertificationForm={setCertificationForm}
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
                title="Delete Certification"
                description="Are you sure you want to delete this certification? This action cannot be undone."
            />
        </div>
    );
}
