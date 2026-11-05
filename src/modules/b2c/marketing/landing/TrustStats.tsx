const stats = [
  { value: '10K+', label: 'Resumes Created' },
  { value: '8K+', label: 'Job Seekers' },
  { value: '16 mins', label: 'Average Resume Creation Time' },
  { value: '90%', label: 'ATS Readability Rate' },
];

// Same container as HeroSection so both sections share one left/right edge. Inside it the layout is
// proportional (percent of that container's width), measured from the Figma frame, so the stats stay
// inset and the heading stays in the same place at every desktop width instead of only at >= 1280px.
export default function TrustStats() {
  return (
    <section aria-labelledby="trust-heading" className="bg-white">
      <div className="mx-auto max-w-[1536px] px-5 pb-16 pt-6 sm:px-8 lg:pb-[110px] lg:pt-11 xl:px-[100px]">
        <div className="grid items-center gap-10 lg:grid-cols-[49.6%_minmax(0,1fr)] lg:gap-x-0">
          <div className="order-2 lg:order-1">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[48.97%_minmax(0,1fr)] lg:gap-x-0 lg:gap-y-[57px] lg:pl-[9.92%]">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <dd className="text-[32px] font-semibold leading-tight text-[#2557a7] lg:text-[42px]">{stat.value}</dd>
                  <dt className="mt-1 text-[13px] font-medium text-gray-700 lg:whitespace-nowrap">{stat.label}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-6 text-xs font-medium text-gray-500 lg:pl-[9.92%]">Figures shown are illustrative.</p>
          </div>

          <div className="order-1 lg:order-2">
            <h2 id="trust-heading" className="text-[26px] font-bold leading-[1.45] text-black sm:text-[32px] lg:max-w-[440px] lg:text-[34px]">
              Trusted by Job Seekers Worldwide
            </h2>
            <p className="mt-4 max-w-[min(86.4%,560px)] text-justify text-sm font-medium leading-[22px] text-gray-700 max-lg:max-w-[540px]">
              From first draft to final interview, CareerBOT helps job seekers build, improve, and customize their
              resumes with guided editing and AI-powered suggestions. Join thousands of job seekers who are taking the
              next step in their careers with confidence.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
