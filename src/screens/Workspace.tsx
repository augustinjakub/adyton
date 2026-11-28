import TitleBar from "../components/TitleBar";
import NavRail from "../components/NavRail";
import VaultList from "../components/VaultList";
import ItemInspector from "../components/ItemInspector";

type WorkspaceProps = {
  onLocked: () => void;
};

function Workspace({ onLocked }: WorkspaceProps) {
  return (
    <div className="h-full grid grid-rows-[50px_1fr] grid-cols-[60px_260px_1fr] animate-fade-in motion-reduce:animate-none">
      <TitleBar />
      <NavRail onLock={onLocked} />
      <VaultList />
      <ItemInspector />
    </div>
  );
}

export default Workspace;
