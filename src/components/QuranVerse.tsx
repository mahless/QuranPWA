import React, { memo } from 'react';
import AyahNumber from './AyahNumber';

import { FormattedQuranText } from './FormattedQuranText';

interface QuranVerseProps {
  text: string;
  number?: number;
  className?: string;
  center?: boolean;
  clampToSixLines?: boolean;
  textRef?: React.Ref<HTMLSpanElement>;
  highlightWords?: readonly string[];
}

/**
 * QuranVerse component for displaying Quranic text with the correct font and styling.
 * It uses the 'quran-text' class defined in index.css which points to the KFGQPC Hafs V3.0 font.
 */
const QuranVerse = memo(({
  text,
  number,
  className = "",
  center = false,
  clampToSixLines,
  textRef,
  highlightWords,
}: QuranVerseProps) => {
  const spanLayoutClass =
    clampToSixLines === undefined
      ? 'inline-block max-w-full px-2'
      : clampToSixLines
        ? 'w-full max-w-full px-2 line-clamp-6'
        : 'block w-full max-w-full px-2';

  return (
    <div className={`${center ? 'quran-text-center' : 'quran-text'} my-2 select-none ${className}`} dir="rtl">
      <span ref={textRef} className={spanLayoutClass}>
        <FormattedQuranText text={text} highlightWords={highlightWords} />
        {number !== undefined && (
          <>
            {" "}
            <AyahNumber 
              number={number} 
              size="lg" 
              className="align-middle"
            />
            {" "}
          </>
        )}
      </span>
    </div>
  );
});

export default QuranVerse;
