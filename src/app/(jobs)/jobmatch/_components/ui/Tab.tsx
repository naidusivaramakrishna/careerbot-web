"use client";

import React from "react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Tab = ({ label, icon, active, onClick }: any) => (
  <button
    type="button"
    onClick={onClick}
    className={`h-9 px-4 rounded-[8px] inline-flex items-center gap-2 font-medium transition-all ${
      active
        ? "bg-[#2557A7] text-white shadow-sm text-label"
        : "text-[#64748B] hover:text-[#2557A7] hover:bg-[#EEF4FF] text-label"
    }`}
  >
    {icon}
    {label}
  </button>
);

export default Tab;
