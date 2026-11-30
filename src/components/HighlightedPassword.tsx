type HighlightedPasswordProps = {
  password: string;
};

function getCharColor(char: string) {
  if (/\d/.test(char)) return "text-accent";
  if (/\p{L}/u.test(char)) return "";
  return "text-ink-secondary";
}

function HighlightedPassword({ password }: HighlightedPasswordProps) {
  return (
    <>
      {Array.from(password).map((char, index) => (
        <span key={index} className={getCharColor(char)}>
          {char}
        </span>
      ))}
    </>
  );
}

export default HighlightedPassword;
