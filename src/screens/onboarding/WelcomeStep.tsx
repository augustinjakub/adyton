import {
  ArrowSquareInIcon,
  DevicesIcon,
  LockKeyIcon,
  type Icon,
} from "@phosphor-icons/react";

type SetupOptionProps = {
  icon: Icon;
  title: string;
  description: string;
  onClick?: () => void;
  disabled?: boolean;
};

function SetupOption({
  icon: OptionIcon,
  title,
  description,
  onClick,
  disabled,
}: SetupOptionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 rounded-sharp p-2 text-left enabled:hover:bg-surface-subtle disabled:opacity-45"
    >
      <div className="grid size-8 place-items-center rounded-sharp bg-surface-subtle text-ink-secondary">
        <OptionIcon size={20} />
      </div>
      <div className="flex flex-col">
        <span className="text-ui font-medium">{title}</span>
        <span className="text-label text-ink-muted">{description}</span>
      </div>
    </button>
  );
}

type WelcomeStepProps = {
  onCreateVault: () => void;
  onJoinVault: () => void;
};

function WelcomeStep({ onCreateVault, onJoinVault }: WelcomeStepProps) {
  return (
    <div className="w-full max-w-80 animate-fade-in motion-reduce:animate-none">
      <h1 className="text-title font-semibold">Welcome to Adyton</h1>
      <p className="mt-1 text-label text-ink-secondary">
        Your passwords stay encrypted on this device.
      </p>

      <div className="-mx-2 mt-3 flex flex-col gap-0.5">
        <SetupOption
          icon={LockKeyIcon}
          title="Create new vault"
          description="Start fresh on this device"
          onClick={onCreateVault}
        />
        <SetupOption
          icon={ArrowSquareInIcon}
          title="Import from another app"
          description="Move passwords from another manager"
          disabled
        />
        <SetupOption
          icon={DevicesIcon}
          title="Add this device"
          description="Join a vault you already use elsewhere"
          onClick={onJoinVault}
        />
      </div>
    </div>
  );
}

export default WelcomeStep;
