export const WIZARD_OVERVIEW_STYLES = `
  /* Guide 4.3: main padding 20px 18px 32px, content wrap max-width 1460px, centred. */
  .jm-container {
    width: 100%;
    max-width: 1460px;
    margin: 0 auto;
    padding: 20px 18px 32px;
  }
  @media (max-width: 760px)  { .jm-container { padding: 12px 12px 26px; } }
  .jm-page-head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: 24px;
    align-items: end;
    margin-bottom: 24px;
  }
  .jm-workspace-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
    margin-bottom: 18px;
  }
  .jm-steps-row {
    display: flex;
    align-items: flex-start;
    justify-content: center;
    gap: 18px;
  }
  @media (max-width: 640px) {
    .jm-steps-row { flex-direction: column; align-items: center; gap: 16px; }
    .jm-steps-arrow { display: none; }
    .jm-landing-card { padding: 28px 20px 24px !important; }
  }
  @media (max-width: 1024px) {
    .jm-page-head { grid-template-columns: 1fr; }
    .jm-workspace-grid { grid-template-columns: 1fr; }
    .jm-landing-card { padding: 32px 40px 28px !important; }
  }
  .jm-start-btn:focus-visible,
  .jm-secondary-btn:focus-visible {
    outline: 2px solid #2557A7;
    outline-offset: 2px;
  }
  .jm-action-btn:hover {
    background: #F8FAFC !important;
    border-color: #C7D8F2 !important;
    color: #1D4A91 !important;
  }
  .jm-sample-item:hover { background: #F8FAFC !important; }
  .jm-start-btn:hover {
    background: #1D4A91 !important;
  }
  .jm-workflow-card:hover {
    border-color: #C7D8F2 !important;
  }
  .jm-task-card {
    transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
  }
  .jm-task-card:hover {
    transform: translateY(-2px);
    border-color: #C7D8F2 !important;
    box-shadow: 0 1px 3px rgba(15,23,42,.06), 0 1px 2px rgba(15,23,42,.04) !important;
  }
`;
