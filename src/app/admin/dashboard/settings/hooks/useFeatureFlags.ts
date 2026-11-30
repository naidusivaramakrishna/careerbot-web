"use client";
import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { getFeatureFlags, updateFeatureFlags } from '@/modules/b2c/admin/api/adminFeatureFlagsApi';
import { FeatureFlag } from '../types';
import { logger } from '@/modules/foundation/logger/logger';
import { extractApiError } from '@/modules/b2c/admin/_utils/apiError';

interface UseFeatureFlagsReturn {
    featureFlags: FeatureFlag[];
    loading: boolean;
    fetchFeatureFlags: () => Promise<void>;
    handleToggleFeature: (flagKey: string, currentValue: boolean) => Promise<void>;
    handleSaveAllFeatures: () => Promise<void>;
}

export const useFeatureFlags = (): UseFeatureFlagsReturn => {
    const [featureFlags, setFeatureFlags] = useState<FeatureFlag[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchFeatureFlags = useCallback(async () => {
        try {
            setLoading(true);
            const response = await getFeatureFlags();
            setFeatureFlags(response.flags);
        } catch (error: unknown) {
            logger.error('Error fetching feature flags:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    const handleToggleFeature = useCallback(async (flagKey: string, currentValue: boolean) => {
        // Optimistic update
        setFeatureFlags(prev =>
            prev.map(flag =>
                flag.key === flagKey ? { ...flag, enabled: !currentValue } : flag
            )
        );

        try {
            await updateFeatureFlags({
                flags: { [flagKey]: !currentValue }
            });

            const formattedKey = flagKey.replace(/_/g, ' ');
            toast.success(`${formattedKey} ${!currentValue ? 'enabled' : 'disabled'}`);
        } catch (error: unknown) {
            logger.error('Error updating feature flag:', error);
            toast.error(extractApiError(error, 'Failed to update feature flag'));
            // Revert on error
            fetchFeatureFlags();
        }
    }, [fetchFeatureFlags]);

    const handleSaveAllFeatures = useCallback(async () => {
        try {
            setLoading(true);
            const flagsObject: Record<string, boolean> = {};
            featureFlags.forEach(flag => {
                flagsObject[flag.key] = flag.enabled;
            });

            await updateFeatureFlags({ flags: flagsObject });
            toast.success('All feature flags saved successfully');
            fetchFeatureFlags();
        } catch (error: unknown) {
            logger.error('Error saving feature flags:', error);
            toast.error(extractApiError(error, 'Failed to save feature flags'));
        } finally {
            setLoading(false);
        }
    }, [featureFlags, fetchFeatureFlags]);

    return {
        featureFlags,
        loading,
        fetchFeatureFlags,
        handleToggleFeature,
        handleSaveAllFeatures,
    };
};
