"use client";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Card = ({ title, children, className = "", action }: any) => (
  <section
    className={`bg-white rounded-[14px] border border-[#E2E8F0] shadow-[0_1px_3px_rgba(15,23,42,.06),0_1px_2px_rgba(15,23,42,.04)] p-5 ${className}`}
  >
    <div className="-mx-5 mb-4">
      <div className="px-5 pb-3 border-b border-[#E2E8F0] flex justify-between items-center">
        <h3 className="text-h3 text-[#111827]">{title}</h3>
        {action}
      </div>
    </div>
    {children}
  </section>
);

export default Card;
