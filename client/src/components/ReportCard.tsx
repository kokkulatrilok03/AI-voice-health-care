import { HealthReport } from "../types";

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="report-field">
      <span className="report-field-label">{label}</span>
      <span className="report-field-value">{value || "Not provided"}</span>
    </div>
  );
}

function ListField({ label, values }: { label: string; values: string[] }) {
  return (
    <div className="report-field">
      <span className="report-field-label">{label}</span>
      {values.length > 0 ? (
        <ul>
          {values.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>
      ) : (
        <span className="report-field-value">Not provided</span>
      )}
    </div>
  );
}

export function ReportCard({ report }: { report: HealthReport }) {
  return (
    <div className="report-card">
      <div className="report-header">
        <h2>Health Intake Report</h2>
        <span className={`completeness-badge ${report.completeness}`}>
          {report.completeness === "complete" ? "COMPLETE" : "PARTIAL INTAKE"}
        </span>
      </div>

      {report.completeness === "partial" && (
        <p className="partial-notice">
          Partial intake — the call ended before all relevant information could be collected.
        </p>
      )}

      <section>
        <h3>Patient Information</h3>
        <Field label="Name" value={report.patientName} />
      </section>

      <section>
        <h3>Primary Concern</h3>
        <Field label="Chief Complaint" value={report.chiefComplaint} />
      </section>

      <section>
        <h3>Timeline</h3>
        <Field label="Onset" value={report.onset} />
        <Field label="Duration" value={report.duration} />
      </section>

      <section>
        <h3>Severity</h3>
        <Field label="Severity" value={report.severity} />
      </section>

      <section>
        <h3>Symptoms</h3>
        <ListField label="Associated Symptoms" values={report.associatedSymptoms} />
      </section>

      <section>
        <h3>Red Flags</h3>
        <ListField label="Mentioned Red Flags" values={report.redFlags} />
      </section>

      <section>
        <h3>Follow-up</h3>
        <Field label="Notes" value={report.followUp} />
      </section>

      <p className="disclaimer">
        This report summarizes information provided during the intake conversation and is not a medical diagnosis.
      </p>
    </div>
  );
}
