import React from 'react';
import { splitQuranTextByStopMarks } from '../utils/arabicUtils';

interface FormattedQuranTextProps {
  text: string;
}

export const FormattedQuranText: React.FC<FormattedQuranTextProps> = ({ text }) => {
  const segments = splitQuranTextByStopMarks(text);

  return (
    <>
      {segments.map((segment, index) =>
        segment.type === 'stop' ? (
          <React.Fragment key={index}>
            {'\u2060'}
            <span className="quran-stop-mark">{'\u00A0' + segment.value}</span>
          </React.Fragment>
        ) : (
          <React.Fragment key={index}>{segment.value}</React.Fragment>
        )
      )}
    </>
  );
};
