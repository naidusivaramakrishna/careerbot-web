const statistics = [
  { value: '10K+', label: 'Resumes created with CareerBOT' },
  { value: '8K+', label: 'Job matches analyzed' },
  { value: '5K+', label: 'Mock interviews completed' },
  { value: '90%', label: 'Users satisfied with CareerBOT' },
];

export default function HomeStatistics() {
  return (
    <section aria-labelledby="homepage-statistics-heading" className="bg-white px-5 py-16 sm:px-6 lg:py-[88px] xl:px-6">
      <div className="mx-auto max-w-[1180px]">
        <div className="mx-auto max-w-[700px] text-center">
          <h2 id="homepage-statistics-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">
            Helping Job Seekers Move Forward
          </h2>
          <p className="mt-2.5 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Everything you need to take the next step in your career.</p>
        </div>

        <dl className="mt-12 grid grid-cols-2 gap-x-7 gap-y-9 text-left min-[961px]:grid-cols-[repeat(4,max-content)] min-[961px]:justify-between min-[961px]:gap-8">
          {statistics.map((statistic) => (
            <div key={statistic.label} className="flex flex-col">
              <dt className="order-2 mt-2.5 text-[15.04px] font-normal leading-[1.65] text-[#3d4b5f] min-[961px]:whitespace-nowrap">{statistic.label}</dt>
              <dd className="order-1 text-[40px] font-extrabold leading-[1.1] tracking-[-0.02em] text-[#2557a7]">{statistic.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 text-center text-sm leading-[1.5] text-[#6b7a8f]">Figures shown are illustrative.</p>
      </div>
    </section>
  );
}
