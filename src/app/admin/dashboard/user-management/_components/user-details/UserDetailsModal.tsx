"use client"

import React, { useState, useCallback } from 'react'
import { X } from 'lucide-react'
import { useUserDetails } from '../../_hooks/useUserDetails'
import { formatDate } from '@/modules/b2c/admin/_utils/formatDate'
import { SlidePanel } from '@/modules/b2c/admin/_components/SlidePanel'
import { UserProfileSection } from './UserProfileSection'
import { UserEditForm, type EditFormData } from './UserEditForm'
import { UserDetailsTabs, DEFAULT_USER_DETAILS_TABS } from './UserDetailsTabs'
import { ActivityTab, PaymentsTab, ResumesTab, SubscriptionTab } from './TabContents'
import { UserActionButtons } from './UserActionButtons'
import { DeleteDialog, SuspendDialog } from './ActionDialogs'
import { UserCreditsSection } from './UserCreditsSection'
import { CreditHistoryTab } from './CreditHistoryTab'
import { useAdminAccess } from '@/app/admin/_hooks/useAdminAccess'

const SUPER_ADMIN_TABS = [...DEFAULT_USER_DETAILS_TABS, 'Credit history'] as const

interface Props {
    userId: string
    onClose: () => void
}

const UserDetailsModal: React.FC<Props> = ({ userId, onClose }) => {
    const {
        user,
        activities,
        loading,
        actionLoading,
        activeTab,
        setActiveTab,
        handleUpdateUser,
        handleSuspendUser,
        handleUnsuspendUser,
        handleDeleteUser
    } = useUserDetails(userId)

    // Role is a UI hint only: add-credits and credit-history are enforced
    // server-side (403 for non-SUPER_ADMIN).
    const { userRole } = useAdminAccess('user-management')
    const isSuperAdmin = userRole === 'SUPER_ADMIN'
    const [creditHistoryVersion, setCreditHistoryVersion] = useState(0)
    const handleCreditsAdded = useCallback(() => {
        setCreditHistoryVersion(v => v + 1)
    }, [])

    const [isEditing, setIsEditing] = useState(false)
    const [showSuspendDialog, setShowSuspendDialog] = useState(false)
    const [showDeleteDialog, setShowDeleteDialog] = useState(false)

    // Handlers
    const handleEdit = useCallback(() => {
        setIsEditing(true)
    }, [])

    const handleCancelEdit = useCallback(() => {
        setIsEditing(false)
    }, [])

    const handleSaveEdit = useCallback(async (data: EditFormData) => {
        const success = await handleUpdateUser(data)
        if (success) {
            setIsEditing(false)
        }
        return success
    }, [handleUpdateUser])

    const handleOpenSuspendDialog = useCallback(() => {
        setShowSuspendDialog(true)
    }, [])

    const handleCloseSuspendDialog = useCallback(() => {
        setShowSuspendDialog(false)
    }, [])

    const handleConfirmSuspend = useCallback(async (reason: string) => {
        const success = await handleSuspendUser(reason)
        if (success) {
            setShowSuspendDialog(false)
        }
        return success
    }, [handleSuspendUser])

    const handleOpenDeleteDialog = useCallback(() => {
        setShowDeleteDialog(true)
    }, [])

    const handleCloseDeleteDialog = useCallback(() => {
        setShowDeleteDialog(false)
    }, [])

    const handleConfirmDelete = useCallback(async (
        reason: string,
        isPermanent: boolean,
        confirmed: boolean
    ) => {
        const success = await handleDeleteUser(reason, isPermanent, confirmed)
        if (success) {
            setShowDeleteDialog(false)
            onClose()
        }
        return success
    }, [handleDeleteUser, onClose])

    if (loading || !user) {
        return (
            <SlidePanel loading>
                <div className="flex items-center justify-center h-96">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
                </div>
            </SlidePanel>
        )
    }

    return (
        <SlidePanel>
                {/* Close Button */}
                <button
                    onClick={onClose}
                    className="absolute top-4 right-4 text-gray-500 cursor-pointer hover:text-gray-800 z-10 transition-colors"
                >
                    <X size={20} />
                </button>

                {/* Header */}
                <h2 className="text-xl font-semibold">User Details</h2>
                <p className="text-sm text-gray-500 mb-4">
                    Complete information about {user.full_name || user.username}
                </p>

                {/* Profile Section */}
                <UserProfileSection
                    user={user}
                    isEditing={isEditing}
                    formatDate={formatDate}
                />

                {/* Credits */}
                <UserCreditsSection
                    userId={user.id}
                    userLabel={user.full_name || user.username || user.email}
                    canAddCredits={isSuperAdmin}
                    onCreditsAdded={handleCreditsAdded}
                />

                {/* Edit Form */}
                {isEditing && (
                    <UserEditForm
                        user={user}
                        onSave={handleSaveEdit}
                        onCancel={handleCancelEdit}
                        loading={actionLoading}
                    />
                )}

                {/* Tabs */}
                <UserDetailsTabs
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    tabs={isSuperAdmin ? SUPER_ADMIN_TABS : DEFAULT_USER_DETAILS_TABS}
                />

                {/* Tab Content */}
                <div className="max-h-[300px] overflow-y-auto">
                    {activeTab === 'Subscription' && (
                        <SubscriptionTab user={user} />
                    )}

                    {activeTab === 'Resumes' && (
                        <ResumesTab
                            resumes={user.resumes || []}
                            formatDate={formatDate}
                        />
                    )}

                    {activeTab === 'Payments' && (
                        <PaymentsTab
                            payments={user.payments || []}
                            formatDate={formatDate}
                        />
                    )}

                    {activeTab === 'Credit history' && isSuperAdmin && (
                        <CreditHistoryTab
                            userId={user.id}
                            refreshKey={creditHistoryVersion}
                        />
                    )}

                    {activeTab === 'Activity' && (
                        <ActivityTab
                            activities={activities}
                        />
                    )}
                </div>

                {/* Action Buttons */}
                {!isEditing && (
                    <UserActionButtons
                        userStatus={user.status}
                        onEdit={handleEdit}
                        onSuspend={handleOpenSuspendDialog}
                        onUnsuspend={handleUnsuspendUser}
                        onDelete={handleOpenDeleteDialog}
                        loading={actionLoading}
                    />
                )}

                {/* Dialogs */}
                {showSuspendDialog && (
                    <SuspendDialog
                        onConfirm={handleConfirmSuspend}
                        onCancel={handleCloseSuspendDialog}
                        loading={actionLoading}
                    />
                )}

                {showDeleteDialog && (
                    <DeleteDialog
                        onConfirm={handleConfirmDelete}
                        onCancel={handleCloseDeleteDialog}
                        loading={actionLoading}
                    />
                )}
        </SlidePanel>
    )
}

export default UserDetailsModal
