import React from 'react';
import { splitQuranTextByStopMarks } from '../utils/arabicUtils';
import { splitQuranTextWithHighlights } from '../utils/searchUtils';

interface FormattedQuranTextProps {
  text: string;
  highlightWords?: readonly string[];
}

export const FormattedQuranText: React.FC<FormattedQuranTextProps> = ({
  text,
  highlightWords,
}) => {
  const segments = splitQuranTextByStopMarks(text);
  const hasHighlights = Boolean(highlightWords && highlightWords.length > 0);

  return (
    <>
      {segments.map((segment, index) => {
        if (segment.type === 'stop') {
          return (
            <React.Fragment key={index}>
              {'\u2060'}
              <span className="quran-stop-mark">{'\u00A0' + segment.value}</span>
            </React.Fragment>
          );
        }
        if (!hasHighlights) {
          return <React.Fragment key={index}>{segment.value}</React.Fragment>;
        }
        const tokens = splitQuranTextWithHighlights(segment.value, highlightWords!);
        return (
          <React.Fragment key={index}>
            {tokens.map((tok, tokIdx) =>
              tok.highlighted ? (
                <mark
                  key={tokIdx}
                  className="bg-emerald-500/15 dark:bg-emerald-400/20 text-emerald-950 dark:text-emerald-100 rounded-[5px] px-[2px] font-normal"
                >
                  {tok.text}
                </mark>
              ) : (
                <React.Fragment key={tokIdx}>{tok.text}</React.Fragment>
              )
            )}
          </React.Fragment>
        );
      })}
    </>
  );
};
