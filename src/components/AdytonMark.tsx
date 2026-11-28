type AdytonMarkProps = {
  size?: number;
  className?: string;
};

const TOP_BOTTOM_X = [3, 6.75, 10.5, 14.25, 18, 21.75, 25.5, 29.25, 33];
const SIDE_Y = [6.625, 11, 15.375];

function AdytonMark({ size = 28, className = "" }: AdytonMarkProps) {
  const width = Math.round(size * (36 / 22));

  return (
    <svg
      width={width}
      height={size}
      viewBox="0 0 36 22"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {TOP_BOTTOM_X.map((x) => (
        <g key={x}>
          <circle cx={x} cy={2.25} r={0.85} />
          <circle cx={x} cy={19.75} r={0.85} />
        </g>
      ))}
      {SIDE_Y.map((y) => (
        <g key={y}>
          <circle cx={3} cy={y} r={0.85} />
          <circle cx={33} cy={y} r={0.85} />
        </g>
      ))}

      <circle cx={27.75} cy={9.25} r={0.85} />
      <circle cx={27.75} cy={12.75} r={0.85} />

      <rect x={8.5} y={6.75} width={4} height={8.5} opacity={0.3} />

      <rect x={7} y={5.25} width={21.5} height={1.5} />
      <rect x={7} y={15.25} width={21.5} height={1.5} />
      <rect x={7} y={6.75} width={1.5} height={8.5} />
      <rect x={12.5} y={6.75} width={1.4} height={2.75} />
      <rect x={12.5} y={12.5} width={1.4} height={2.75} />
      <rect x={23.5} y={6.75} width={1.4} height={2.75} />
      <rect x={23.5} y={12.5} width={1.4} height={2.75} />
    </svg>
  );
}

export default AdytonMark;
