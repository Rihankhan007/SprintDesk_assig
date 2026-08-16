import { useRef, useState } from 'react';
import { Card, CardHeader, EmptyState, IconButton } from '@/components/ui';
import { useToast } from '@/hooks/useToast';
import { exportSvgAsPng } from '@/lib/exportPng';
import { useChartTheme } from '../chartTheme';

export interface ChartCardProps {
  title: string;
  description: string;
  /** Plain-language summary of the data, for users who cannot see the chart. */
  summary: string;
  isEmpty?: boolean;
  exportFileName: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Shared chrome for every chart: heading, PNG export, and — importantly — a
 * text summary. A `<svg>` full of `<path>` elements is meaningless to a screen
 * reader, so each chart is wrapped in an `img`-role figure with a description
 * that states the actual numbers.
 */
export function ChartCard({
  title,
  description,
  summary,
  isEmpty = false,
  exportFileName,
  actions,
  children,
}: ChartCardProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const theme = useChartTheme();
  const { success, error } = useToast();
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await exportSvgAsPng(chartRef.current, exportFileName, theme.tooltipBackground);
      success('Chart exported', `${exportFileName}.png saved to your downloads.`);
    } catch (cause) {
      error('Export failed', cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Card className="flex flex-col">
      <CardHeader
        title={title}
        description={description}
        actions={
          <>
            {actions}
            <IconButton
              icon="download"
              label={`Export ${title} as PNG`}
              size="sm"
              disabled={isEmpty || isExporting}
              onClick={() => void handleExport()}
            />
          </>
        }
      />

      <div className="flex-1 px-2 pb-3 sm:px-3">
        {isEmpty ? (
          <EmptyState
            icon="analytics"
            title="Not enough data yet"
            description="Add or complete tasks on the sprint board and this chart will fill in."
          />
        ) : (
          <div ref={chartRef} role="img" aria-label={`${title}. ${summary}`}>
            {children}
          </div>
        )}
      </div>
    </Card>
  );
}
