import { zodResolver } from '@hookform/resolvers/zod';
import type { CsvImportField, CsvImportResponse } from '@jobtrack/shared';
import { Upload } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCsvImportMutation } from '@/hooks/use-import-export';
import { ApiClientError } from '@/lib/api-client';
import { readFileAsText } from '@/lib/file-utils';
import { type CsvMappingFormValues, csvMappingFormSchema } from '@/schemas/import-export.schema';

const MAPPING_FIELDS: { key: CsvImportField; label: string; required?: boolean }[] = [
  { key: 'companyName', label: 'Company Name', required: true },
  { key: 'jobTitle', label: 'Job Title', required: true },
  { key: 'jobUrl', label: 'Job URL' },
  { key: 'companyWebsite', label: 'Company Website' },
  { key: 'companyLocation', label: 'Company HQ' },
  { key: 'location', label: 'Job Location' },
  { key: 'workMode', label: 'Work Mode' },
  { key: 'employmentType', label: 'Employment Type' },
  { key: 'salaryMin', label: 'Salary Min' },
  { key: 'salaryMax', label: 'Salary Max' },
  { key: 'salaryCurrency', label: 'Salary Currency' },
  { key: 'experienceLevel', label: 'Experience Level' },
  { key: 'jobDescription', label: 'Job Description' },
  { key: 'jobSourceName', label: 'Job Source' },
  { key: 'statusName', label: 'Status' },
  { key: 'appliedAt', label: 'Applied Date' },
  { key: 'priority', label: 'Priority' },
  { key: 'notes', label: 'Notes' },
];

export function CsvImportCard({ selectClass }: { selectClass: string }) {
  const csvImport = useCsvImportMutation();
  const [csvText, setCsvText] = useState('');
  const [csvPreview, setCsvPreview] = useState<CsvImportResponse | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);

  const form = useForm<CsvMappingFormValues>({
    resolver: zodResolver(csvMappingFormSchema),
    defaultValues: {
      mapping: {},
      skipDuplicates: true,
    },
  });

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setCsvError(null);
    setCsvPreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setCsvError('CSV file exceeds 1.8 MB limit.');
      return;
    }
    try {
      const text = await readFileAsText(file);
      setCsvText(text);
      const preview = await csvImport.mutateAsync({ csvText: text, mode: 'preview' });
      setCsvPreview(preview);
      form.reset({
        mapping: preview.suggestedMapping as Record<string, string | undefined>,
        skipDuplicates: true,
      });
    } catch (err) {
      setCsvError(err instanceof ApiClientError ? err.message : 'Unable to preview CSV.');
    }
  };

  const toCleanMapping = (raw: Record<string, string | undefined>): Record<string, string> => {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v) clean[k] = v;
    }
    return clean;
  };

  const handleRevalidateMapping = form.handleSubmit(async (values) => {
    if (!csvText) return;
    setCsvError(null);
    try {
      const preview = await csvImport.mutateAsync({
        csvText,
        mode: 'preview',
        mapping: toCleanMapping(values.mapping),
      });
      setCsvPreview(preview);
    } catch (err) {
      setCsvError(err instanceof ApiClientError ? err.message : 'Unable to validate CSV mapping.');
    }
  });

  const handleCommitCsv = form.handleSubmit(async (values) => {
    if (!csvText) return;
    setCsvError(null);
    try {
      const committed = await csvImport.mutateAsync({
        csvText,
        mode: 'commit',
        mapping: toCleanMapping(values.mapping),
        skipDuplicates: values.skipDuplicates,
      });
      setCsvPreview(committed);
    } catch (err) {
      setCsvError(err instanceof ApiClientError ? err.message : 'CSV import failed.');
    }
  });

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
          CSV Application Import
        </CardTitle>
        <CardDescription>
          Map columns, inspect invalid rows & duplicates, then confirm import.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium" htmlFor="csv-upload">
            Select CSV File
          </label>
          <input
            id="csv-upload"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              void handleCsvFileChange(e);
            }}
            className="block w-full rounded-md text-xs text-muted-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        {csvError && (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text"
          >
            {csvError}
          </div>
        )}

        {csvPreview && (
          <form onSubmit={handleCommitCsv} className="space-y-4 rounded-md border p-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="outline">Rows: {csvPreview.totalRows}</Badge>
              <Badge variant="secondary">Valid: {csvPreview.validCount}</Badge>
              {csvPreview.invalidRows.length > 0 && (
                <Badge variant="destructive">Invalid: {csvPreview.invalidRows.length}</Badge>
              )}
              {csvPreview.duplicates.length > 0 && (
                <Badge variant="outline">Duplicates: {csvPreview.duplicates.length}</Badge>
              )}
            </div>

            <div className="grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {MAPPING_FIELDS.map((field) => {
                const fieldErr = (
                  form.formState.errors.mapping as Record<string, { message?: string }> | undefined
                )?.[field.key]?.message;
                return (
                  <div key={field.key} className="min-w-0">
                    <label
                      className="mb-1 block text-[11px] font-medium text-muted-foreground"
                      htmlFor={`map-${field.key}`}
                    >
                      {field.label} {field.required ? '*' : ''}
                    </label>
                    <select
                      id={`map-${field.key}`}
                      {...form.register(`mapping.${field.key}`)}
                      className={`${selectClass} w-full`}
                    >
                      <option value="">-- Ignore --</option>
                      {csvPreview.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    {fieldErr && (
                      <p className="mt-0.5 text-[11px] text-destructive-text">{fieldErr}</p>
                    )}
                  </div>
                );
              })}
            </div>

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                {...form.register('skipDuplicates')}
                className="h-4 w-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span>Skip detected duplicate applications during import</span>
            </label>

            {csvPreview.invalidRows.length > 0 && (
              <div className="max-h-32 overflow-y-auto rounded border border-destructive/30 bg-destructive/5 p-2 text-xs">
                <p className="font-semibold text-destructive-text">Invalid Rows Reported:</p>
                <ul className="mt-1 space-y-0.5 text-muted-foreground">
                  {csvPreview.invalidRows.slice(0, 10).map((issue) => (
                    <li key={issue.rowNumber}>
                      Row {issue.rowNumber}: {issue.reason}
                    </li>
                  ))}
                </ul>
                {csvPreview.invalidRows.length > 10 && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    + {csvPreview.invalidRows.length - 10} more invalid rows.
                  </p>
                )}
              </div>
            )}

            {csvPreview.duplicates.length > 0 && (
              <div className="max-h-32 overflow-y-auto rounded border bg-muted/40 p-2 text-xs">
                <p className="font-semibold text-foreground">Potential Duplicates Detected:</p>
                <ul className="mt-1 space-y-0.5 text-muted-foreground">
                  {csvPreview.duplicates.slice(0, 10).map((dup) => (
                    <li key={dup.rowNumber}>
                      Row {dup.rowNumber}: {dup.companyName} — {dup.jobTitle} ({dup.reason})
                    </li>
                  ))}
                </ul>
                {csvPreview.duplicates.length > 10 && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    + {csvPreview.duplicates.length - 10} more duplicates.
                  </p>
                )}
              </div>
            )}

            {csvPreview.previewRows.length > 0 && (
              <div className="overflow-x-auto rounded border">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-2 py-1">Row</th>
                      <th className="px-2 py-1">Company</th>
                      <th className="px-2 py-1">Role</th>
                      <th className="px-2 py-1">Dup</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {csvPreview.previewRows.slice(0, 5).map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="px-2 py-1">{r.rowNumber}</td>
                        <td className="px-2 py-1 font-medium">{r.companyName}</td>
                        <td className="px-2 py-1">{r.jobTitle}</td>
                        <td className="px-2 py-1">{r.isDuplicate ? 'Yes' : 'No'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {csvPreview.mode === 'commit' && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                Imported {csvPreview.importedCount} applications (skipped{' '}
                {csvPreview.skippedDuplicateCount} duplicates).
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={csvImport.isPending}
                onClick={() => {
                  void handleRevalidateMapping();
                }}
              >
                Re-preview Mapping
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={csvImport.isPending || csvPreview.validCount === 0}
              >
                {csvImport.isPending
                  ? 'Importing...'
                  : `Import ${csvPreview.validCount} Valid Rows`}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
