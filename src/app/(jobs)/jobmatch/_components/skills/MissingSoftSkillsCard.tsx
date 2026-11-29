"use client";

import React, { useState, useCallback, useMemo } from "react";
import ListSection from "./ListSection";
import { MissingSoftSkillsCardProps, MatchedMap } from "@/modules/b2c/jobmatch/types";

const MissingSoftSkillsCard: React.FC<MissingSoftSkillsCardProps> = ({
  className = "",
  softSkills = [],
  onAddSkill,
  onRemoveSkill,
}) => {
  const [matched, setMatched] = useState<MatchedMap>({});

  // Track all skills that have been added to keep them visible
  const [addedSkills, setAddedSkills] = useState<string[]>([]);

  const toggle = useCallback(
    (skill: string) => {
      const isCurrentlyMatched = matched[skill];
      if (isCurrentlyMatched) {
        return; // Don't allow toggle off via this button, use remove instead
      }

      setMatched((prev) => ({ ...prev, [skill]: true }));
      // Add to our tracking list to keep it visible
      if (!addedSkills.includes(skill)) {
        setAddedSkills((prev) => [...prev, skill]);
      }

      if (onAddSkill) {
        onAddSkill(skill).catch((err) => {
          console.error("Failed to add soft skill:", err);
          setMatched((p) => ({ ...p, [skill]: false }));
          // Remove from tracking if API failed
          setAddedSkills((prev) => prev.filter((s) => s !== skill));
        });
      }
    },
    [onAddSkill, matched, addedSkills]
  );

  const remove = useCallback(
    (skill: string) => {
      if (onRemoveSkill) {
        onRemoveSkill(skill)
          .then(() => {
            setMatched((prev) => ({ ...prev, [skill]: false }));
            // Remove from our tracking list
            setAddedSkills((prev) => prev.filter((s) => s !== skill));
          })
          .catch((err) => {
            console.error("Failed to remove soft skill:", err);
          });
      } else {
        // Fallback: just update local state if no API handler
        setMatched((prev) => ({ ...prev, [skill]: false }));
        setAddedSkills((prev) => prev.filter((s) => s !== skill));
      }
    },
    [onRemoveSkill]
  );

  const totalSelected = useMemo(() => {
    return Object.values(matched).filter(Boolean).length;
  }, [matched]);

  // Merge prop skills with locally added skills to keep them visible
  const mergedSkills = useMemo(() => {
    const merged = new Set([...softSkills, ...addedSkills]);
    return Array.from(merged);
  }, [softSkills, addedSkills]);

  return (
    <div className={`bg-white rounded-[14px] p-5 border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,.06),0_1px_2px_rgba(15,23,42,.04)] space-y-4 ${className}`}>
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-h3 text-[#111827]">Soft Skills</h3>
          <p className="text-body-sm text-[#64748B] mt-[5px]">Click to add · ✕ to remove</p>
        </div>
        <div className="px-[11px] py-[3px] rounded-full bg-[#EEF4FF] border border-[#C7D8F2]">
          <span className="text-[12px] font-bold leading-[1.5] text-[#2557A7]">
            {totalSelected} / {mergedSkills.length} added
          </span>
        </div>
      </div>

      <div className="bg-[#F8FAFC] rounded-[10px] p-4 border border-[#E2E8F0] max-h-105 overflow-y-auto">
        <ListSection
          title="🟣 Soft Skills"
          titleColor="text-[#2557A7]"
          items={mergedSkills}
          matchedMap={matched}
          onToggle={toggle}
          onRemove={remove}
        />
      </div>
    </div>
  );
};

export default MissingSoftSkillsCard;
