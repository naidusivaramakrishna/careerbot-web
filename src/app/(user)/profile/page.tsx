"use client";
import React, { useEffect, useState } from "react";
import RightSection from "@/modules/candidate-features/profile/_components/RightSection";
import MainSection from "@/modules/candidate-features/profile/_components/MainSection";
import { ProfileContextProvider } from "@/modules/candidate-features/profile/context/ProfileContext";
import { useDashboard } from "@/modules/b2c/dashboard/DashboardContext";
import { getProfile } from "@/modules/candidate-features/profile/userApi";
import { EmailVerificationBanner } from "@/modules/foundation/session-ui/EmailVerificationBanner";
import { useIsStudentOnly } from "@/modules/college/institution/hooks/useCollegeMembership";
import { useStudentRecord } from "@/hooks/useStudentRecord";
import { ProfileStudentRecordProvider } from "@/modules/candidate-features/profile/doors/studentRecordSlot";

const ProfileContent = () => {
    const { data: dashboardData } = useDashboard();
    // Same rule the backend uses to pick the student formula.
    const weightedForStudent = useIsStudentOnly();
    const [userEmail, setUserEmail] = useState<string | null>(null);
    const [isEmailVerified, setIsEmailVerified] = useState<boolean>(false);

    useEffect(() => {
        const fetchEmailData = async () => {
            try {
                const profile = await getProfile();
                setUserEmail(profile.email ?? null);
                setIsEmailVerified(profile.is_verified ?? false);
            } catch (error) {
                console.error("Failed to fetch profile:", error);
            }
        };

        fetchEmailData();
    }, []);

    return (
        <div className="ml-4">
            <h1 className="text-xl font-bold mt-4 text-gray-800">Profile</h1>

            <div className="min-h-screen bg-[#F4F6F9] px-4 mt-4 rounded-tl-[20px] rounded-bl-[20px] flex flex-col gap-4">
                {/* Main content flex row */}
                <div className="flex gap-4 w-full">
                    {/* Left column: Banner and MainSection */}
                    <div className="flex-4 min-w-0 flex flex-col ">
                        {/* Email Verification Banner - Matches MainSection width */}
                        {userEmail && !isEmailVerified && (
                            <EmailVerificationBanner userEmail={userEmail} isVerified={isEmailVerified} />
                        )}
                        <MainSection />
                    </div>
                    {/* Right column: RightSection */}
                    <RightSection
                        completeness={dashboardData?.profile?.completeness ?? 0}
                        missingFields={dashboardData?.profile?.missing_fields ?? []}
                        weightedForStudent={weightedForStudent}
                    />
                </div>
            </div>
        </div>
    );
};

export default function ProfilePage() {
    // AB#3498 follow-up: the profile's College tab gets the college student record through this slot (the profile module
    // may not import college code); ProfileTabs still calls the hook itself, at the same place as before.
    return (
        <ProfileStudentRecordProvider useStudentRecord={useStudentRecord}>
            <ProfileContextProvider>
                <ProfileContent />
            </ProfileContextProvider>
        </ProfileStudentRecordProvider>
    );
}
