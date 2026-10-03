import React from 'react';
import { cn } from '../../utils/cn';

interface FadeInProps {
  children: React.ReactNode;
  delayMs?: number | undefined;
  className?: string | undefined;
  style?: React.CSSProperties | undefined;
}

export const FadeIn: React.FC<FadeInProps> = ({
  children,
  delayMs = 0,
  className,
  style,
}) => {
  return (
    <div
      className={cn('animate-fade-slide-in', className)}
      style={{
        ...(delayMs ? { animationDelay: `${String(delayMs)}ms` } : {}),
        ...style,
      }}
    >
      {children}
    </div>
  );
};

interface ScalePopProps {
  children: React.ReactNode;
  className?: string | undefined;
}

export const ScalePop: React.FC<ScalePopProps> = ({ children, className }) => {
  return <div className={cn('animate-scale-pop', className)}>{children}</div>;
};
