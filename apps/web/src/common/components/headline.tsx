import { BlankText } from '@/common/components/blank-text';
import { fitType } from '@/common/helpers/poster-seed';

export const Headline = ({
  children,
  as: Tag = 'h1',
  max = 22,
  className = '',
}: {
  children: string;
  as?: 'h1' | 'h2';
  max?: number;
  className?: string;
}) => {
  const size = fitType(children, { width: 100, height: 64, max, glyph: 0.6, leading: 0.95 });
  return (
    <div className={`@container ${className}`}>
      <Tag className="display !leading-[0.95]" style={{ fontSize: `${size}cqw` }}>
        {children}
      </Tag>
    </div>
  );
};

export const BlankHeadline = ({ max = 22, lines = 2 }: { max?: number; lines?: 1 | 2 }) => (
  <div className="@container">
    <p className="display !leading-[0.95]" style={{ fontSize: `${max}cqw` }}>
      <BlankText width="78%" />
      {lines === 2 && (
        <>
          <br />
          <BlankText width="54%" />
        </>
      )}
    </p>
  </div>
);
