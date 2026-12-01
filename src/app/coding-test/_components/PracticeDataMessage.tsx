'use client';

export default function PracticeDataMessage({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div role={retry ? 'alert' : 'status'} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-100 bg-white p-4 text-sm text-slate-700">
      {message}
      {retry && (
        <button type="button" onClick={retry} className="rounded-md border border-blue-500 px-3 py-1.5 font-semibold text-blue-700 hover:bg-blue-50">
          Try again
        </button>
      )}
    </div>
  );
}
