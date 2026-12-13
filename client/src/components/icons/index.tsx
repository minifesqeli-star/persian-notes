/**
 * SAMPA icon system — Solar Icons by 480 Design (CC BY 4.0).
 *
 * ONE icon language for the whole application. Every interface icon comes
 * through this module; no page imports an icon library directly and no raw SVG
 * lives in a component.
 *
 *   light shell   Solar **Bold Duotone** — a two-tone mark: the silhouette
 *                 sits at 60 % and the inner detail stays at full strength,
 *                 which reads calm on white without going thin.
 *   dark shell    Solar **Bold** — the same glyph cut solid at full strength.
 *                 On the palette-tinted dark glass the 60 % duotone body
 *                 turns into a grey smudge that swallows the detail, so the
 *                 small sizes (14–22px) stop reading as an icon at all. The
 *                 solid cut keeps every counter shape and every separator, so
 *                 the mark stays crisp instead of blobby.
 *
 * Both sets are imported per icon, and each export below picks the right cut
 * from the `dark` class on <html> — the single theme source of truth that
 * hooks/useTheme.ts writes. Icons subscribe through useSyncExternalStore, so
 * one MutationObserver flips every glyph at once: no duplicated SVG in the
 * DOM, no wrapper element per call site, no re-render of the app.
 *
 *   accent weight  Solar **Bold** — exported as `…BoldIcon` for the selected
 *                  navigation destination (AppLayout) and a saved/favourite
 *                  status mark (NoteCard); solid in both themes on purpose.
 *
 * Usage — always through the semantic name, always sized by class or `size`:
 *
 *   <MagnifierIcon className="h-4 w-4" aria-hidden="true" />
 *   <StarIcon size={16} color="currentColor" alt="علاقه‌مندی" />
 *
 * Global defaults (size, stroke width, duotone opacity) come from
 * <IconProvider>; colour always resolves through `currentColor` so the
 * existing token classes (text-ink-500, text-accent-700, …) still drive the
 * theme. RTL-safe: icons never carry a physical direction of their own.
 *
 * Imports are per-icon (not the whole catalogue), so the bundle only carries
 * the glyphs this file actually lists.
 */
import type { ReactNode } from 'react';
import { icon } from './core';
export type { IconComponent } from './core';
import { SolarProvider } from '@solar-icons/react/lib/SolarProvider';
import type { IconProps } from '@solar-icons/react/lib/types';

/* Solar Bold Duotone — the light-shell weight */
import {
  AddCircleIcon as AddCircleDuotoneIcon,
  AddIcon as AddDuotoneIcon,
  AddSquareIcon as AddSquareDuotoneIcon,
  AlignBottomIcon as AlignBottomDuotoneIcon,
  AlignHorizontalSpacingIcon as AlignHorizontalSpacingDuotoneIcon,
  AlignTopIcon as AlignTopDuotoneIcon,
  AlignVerticalCenterIcon as AlignVerticalCenterDuotoneIcon,
  AltArrowDownIcon as AltArrowDownDuotoneIcon,
  AltArrowLeftIcon as AltArrowLeftDuotoneIcon,
  AltArrowRightIcon as AltArrowRightDuotoneIcon,
  ArrowDownIcon as ArrowDownDuotoneIcon,
  ArrowDownToLineIcon as ArrowDownToLineDuotoneIcon,
  ArrowLeftIcon as ArrowLeftDuotoneIcon,
  ArrowLeftUpIcon as ArrowLeftUpDuotoneIcon,
  ArrowRightIcon as ArrowRightDuotoneIcon,
  ArrowToDownRightIcon as ArrowToDownRightDuotoneIcon,
  ArrowUpIcon as ArrowUpDuotoneIcon,
  ArrowUpToLineIcon as ArrowUpToLineDuotoneIcon,
  BellIcon as BellDuotoneIcon,
  BillIcon as BillDuotoneIcon,
  BodyIcon as BodyDuotoneIcon,
  BoltIcon as BoltDuotoneIcon,
  Book2Icon as Book2DuotoneIcon,
  BoxIcon as BoxDuotoneIcon,
  BracesIcon as BracesDuotoneIcon,
  BuildingsIcon as BuildingsDuotoneIcon,
  CalculatorMinimalisticIcon as CalculatorMinimalisticDuotoneIcon,
  CameraIcon as CameraDuotoneIcon,
  ChatSquareIcon as ChatSquareDuotoneIcon,
  CheckCircleIcon as CheckCircleDuotoneIcon,
  CheckIcon as CheckDuotoneIcon,
  CheckReadIcon as CheckReadDuotoneIcon,
  CheckSquareIcon as CheckSquareDuotoneIcon,
  ChecklistIcon as ChecklistDuotoneIcon,
  CircleDotIcon as CircleDotDuotoneIcon,
  CircleIcon as CircleDuotoneIcon,
  ClipboardPasteIcon as ClipboardPasteDuotoneIcon,
  ClockCircleIcon as ClockCircleDuotoneIcon,
  CloseIcon as CloseDuotoneIcon,
  CloudIcon as CloudDuotoneIcon,
  CodeIcon as CodeDuotoneIcon,
  CoinsIcon as CoinsDuotoneIcon,
  Columns2Icon as Columns2DuotoneIcon,
  CopyIcon as CopyDuotoneIcon,
  CrownIcon as CrownDuotoneIcon,
  CursorClickIcon as CursorClickDuotoneIcon,
  DangerCircleIcon as DangerCircleDuotoneIcon,
  DangerTriangleIcon as DangerTriangleDuotoneIcon,
  DatabaseIcon as DatabaseDuotoneIcon,
  DiamondIcon as DiamondDuotoneIcon,
  DiceIcon as DiceDuotoneIcon,
  DisketteIcon as DisketteDuotoneIcon,
  DnaIcon as DnaDuotoneIcon,
  DocumentTextIcon as DocumentTextDuotoneIcon,
  DocumentsIcon as DocumentsDuotoneIcon,
  DoubleAltArrowLeftIcon as DoubleAltArrowLeftDuotoneIcon,
  DoubleAltArrowRightIcon as DoubleAltArrowRightDuotoneIcon,
  DownloadIcon as DownloadDuotoneIcon,
  EraserIcon as EraserDuotoneIcon,
  EyeClosedIcon as EyeClosedDuotoneIcon,
  EyeIcon as EyeDuotoneIcon,
  FileAddIcon as FileAddDuotoneIcon,
  FileAudioIcon as FileAudioDuotoneIcon,
  FileCodeIcon as FileCodeDuotoneIcon,
  FileDownloadIcon as FileDownloadDuotoneIcon,
  FileSendIcon as FileSendDuotoneIcon,
  FileStackIcon as FileStackDuotoneIcon,
  FileTypeIcon as FileTypeDuotoneIcon,
  FileZipIcon as FileZipDuotoneIcon,
  FlaskIcon as FlaskDuotoneIcon,
  FolderOpenIcon as FolderOpenDuotoneIcon,
  FolderTreeIcon as FolderTreeDuotoneIcon,
  ForbiddenCircleIcon as ForbiddenCircleDuotoneIcon,
  FrameIcon as FrameDuotoneIcon,
  GalleryAddIcon as GalleryAddDuotoneIcon,
  GalleryIcon as GalleryDuotoneIcon,
  GalleryWideIcon as GalleryWideDuotoneIcon,
  GiftIcon as GiftDuotoneIcon,
  GitPullRequestIcon as GitPullRequestDuotoneIcon,
  GlobeIcon as GlobeDuotoneIcon,
  Grid2x2Icon as Grid2x2DuotoneIcon,
  Grid3x3Icon as Grid3x3DuotoneIcon,
  HamburgerMenuIcon as HamburgerMenuDuotoneIcon,
  HashtagIcon as HashtagDuotoneIcon,
  HeartPulseIcon as HeartPulseDuotoneIcon,
  HighlighterIcon as HighlighterDuotoneIcon,
  HistoryIcon as HistoryDuotoneIcon,
  InfoCircleIcon as InfoCircleDuotoneIcon,
  KeyIcon as KeyDuotoneIcon,
  KeyboardIcon as KeyboardDuotoneIcon,
  LayersIcon as LayersDuotoneIcon,
  LayoutListIcon as LayoutListDuotoneIcon,
  LetterOpenedIcon as LetterOpenedDuotoneIcon,
  LightbulbIcon as LightbulbDuotoneIcon,
  LinkIcon as LinkDuotoneIcon,
  LinkMinimalisticIcon as LinkMinimalisticDuotoneIcon,
  ListIcon as ListDuotoneIcon,
  ListIndentDecreaseIcon as ListIndentDecreaseDuotoneIcon,
  ListIndentIncreaseIcon as ListIndentIncreaseDuotoneIcon,
  ListOrderedIcon as ListOrderedDuotoneIcon,
  ListVerticalIcon as ListVerticalDuotoneIcon,
  LoaderIcon as LoaderDuotoneIcon,
  LockIcon as LockDuotoneIcon,
  LogoutIcon as LogoutDuotoneIcon,
  MagicWand2Icon as MagicWand2DuotoneIcon,
  MagicWand3Icon as MagicWand3DuotoneIcon,
  MagnifierIcon as MagnifierDuotoneIcon,
  MagnifierZoomInIcon as MagnifierZoomInDuotoneIcon,
  MagnifierZoomOutIcon as MagnifierZoomOutDuotoneIcon,
  MaximizeIcon as MaximizeDuotoneIcon,
  MaximizeSquare2Icon as MaximizeSquare2DuotoneIcon,
  MedicalKitIcon as MedicalKitDuotoneIcon,
  MenuDotsIcon as MenuDotsDuotoneIcon,
  MenuDotsVerticalIcon as MenuDotsVerticalDuotoneIcon,
  MicrophoneIcon as MicrophoneDuotoneIcon,
  MinusIcon as MinusDuotoneIcon,
  MoveIcon as MoveDuotoneIcon,
  NotebookIcon as NotebookDuotoneIcon,
  NotesIcon as NotesDuotoneIcon,
  PaintBrushIcon as PaintBrushDuotoneIcon,
  Palette2Icon as Palette2DuotoneIcon,
  PaletteIcon as PaletteDuotoneIcon,
  PanelLeftIcon as PanelLeftDuotoneIcon,
  PanelRightCloseIcon as PanelRightCloseDuotoneIcon,
  PanelRightOpenIcon as PanelRightOpenDuotoneIcon,
  PanelsTopLeftIcon as PanelsTopLeftDuotoneIcon,
  ParagraphIcon as ParagraphDuotoneIcon,
  PauseIcon as PauseDuotoneIcon,
  Pen2Icon as Pen2DuotoneIcon,
  PenIcon as PenDuotoneIcon,
  PenNewSquareIcon as PenNewSquareDuotoneIcon,
  PenToolIcon as PenToolDuotoneIcon,
  PlayIcon as PlayDuotoneIcon,
  PlugCircleIcon as PlugCircleDuotoneIcon,
  PrinterIcon as PrinterDuotoneIcon,
  PulseIcon as PulseDuotoneIcon,
  QuestionCircleIcon as QuestionCircleDuotoneIcon,
  QuoteIcon as QuoteDuotoneIcon,
  RectangleIcon as RectangleDuotoneIcon,
  RefreshIcon as RefreshDuotoneIcon,
  RepeatIcon as RepeatDuotoneIcon,
  RepeatOneIcon as RepeatOneDuotoneIcon,
  RestartIcon as RestartDuotoneIcon,
  Rows3Icon as Rows3DuotoneIcon,
  ScissorsIcon as ScissorsDuotoneIcon,
  SendSquareIcon as SendSquareDuotoneIcon,
  SeparatorHorizontalIcon as SeparatorHorizontalDuotoneIcon,
  ServerIcon as ServerDuotoneIcon,
  SettingsIcon as SettingsDuotoneIcon,
  SettingsMinimalisticIcon as SettingsMinimalisticDuotoneIcon,
  ShieldCheckIcon as ShieldCheckDuotoneIcon,
  ShieldWarningIcon as ShieldWarningDuotoneIcon,
  ShopIcon as ShopDuotoneIcon,
  SquareAcademicCapIcon as SquareAcademicCapDuotoneIcon,
  SquareDashedIcon as SquareDashedDuotoneIcon,
  SquareShareLineIcon as SquareShareLineDuotoneIcon,
  StarIcon as StarDuotoneIcon,
  StarsIcon as StarsDuotoneIcon,
  StructureIcon as StructureDuotoneIcon,
  SubscriptIcon as SubscriptDuotoneIcon,
  SuperscriptIcon as SuperscriptDuotoneIcon,
  TableIcon as TableDuotoneIcon,
  TableMinimalisticIcon as TableMinimalisticDuotoneIcon,
  TestTubeIcon as TestTubeDuotoneIcon,
  TextAlignCenterIcon as TextAlignCenterDuotoneIcon,
  TextAlignLeftIcon as TextAlignLeftDuotoneIcon,
  TextAlignRightIcon as TextAlignRightDuotoneIcon,
  TextBoldIcon as TextBoldDuotoneIcon,
  TextCrossIcon as TextCrossDuotoneIcon,
  TextFieldFocusIcon as TextFieldFocusDuotoneIcon,
  TextFieldIcon as TextFieldDuotoneIcon,
  TextHeadingIcon as TextHeadingDuotoneIcon,
  TextItalicIcon as TextItalicDuotoneIcon,
  TextSelectionIcon as TextSelectionDuotoneIcon,
  TextSquare2Icon as TextSquare2DuotoneIcon,
  TextSquareIcon as TextSquareDuotoneIcon,
  TextUnderlineIcon as TextUnderlineDuotoneIcon,
  TransferHorizontalIcon as TransferHorizontalDuotoneIcon,
  TrashBinMinimalisticIcon as TrashBinMinimalisticDuotoneIcon,
  Tuning2Icon as Tuning2DuotoneIcon,
  UndoLeftIcon as UndoLeftDuotoneIcon,
  UndoRightIcon as UndoRightDuotoneIcon,
  UnlinkIcon as UnlinkDuotoneIcon,
  UploadIcon as UploadDuotoneIcon,
  UserCheckIcon as UserCheckDuotoneIcon,
  UserIcon as UserDuotoneIcon,
  UserPlusIcon as UserPlusDuotoneIcon,
  UserRoundedIcon as UserRoundedDuotoneIcon,
  UsersGroupRoundedIcon as UsersGroupRoundedDuotoneIcon,
  VerifiedCheckIcon as VerifiedCheckDuotoneIcon,
  WalletIcon as WalletDuotoneIcon,
  WaterdropIcon as WaterdropDuotoneIcon,
  WiFiOffIcon as WiFiOffDuotoneIcon,
  Widget4Icon as Widget4DuotoneIcon,
  Widget6Icon as Widget6DuotoneIcon,
  WidgetIcon as WidgetDuotoneIcon,
} from '@solar-icons/react/bold-duotone';

/* Solar Bold — the dark-shell weight and the selected-state marks below */
import {
  AddCircleIcon as AddCircleSolidIcon,
  AddIcon as AddSolidIcon,
  AddSquareIcon as AddSquareSolidIcon,
  AlignBottomIcon as AlignBottomSolidIcon,
  AlignHorizontalSpacingIcon as AlignHorizontalSpacingSolidIcon,
  AlignTopIcon as AlignTopSolidIcon,
  AlignVerticalCenterIcon as AlignVerticalCenterSolidIcon,
  AltArrowDownIcon as AltArrowDownSolidIcon,
  AltArrowLeftIcon as AltArrowLeftSolidIcon,
  AltArrowRightIcon as AltArrowRightSolidIcon,
  ArrowDownIcon as ArrowDownSolidIcon,
  ArrowDownToLineIcon as ArrowDownToLineSolidIcon,
  ArrowLeftIcon as ArrowLeftSolidIcon,
  ArrowLeftUpIcon as ArrowLeftUpSolidIcon,
  ArrowRightIcon as ArrowRightSolidIcon,
  ArrowToDownRightIcon as ArrowToDownRightSolidIcon,
  ArrowUpIcon as ArrowUpSolidIcon,
  ArrowUpToLineIcon as ArrowUpToLineSolidIcon,
  BellIcon as BellSolidIcon,
  BillIcon as BillSolidIcon,
  BodyIcon as BodySolidIcon,
  BoltIcon as BoltSolidIcon,
  Book2Icon as Book2SolidIcon,
  BoxIcon as BoxSolidIcon,
  BracesIcon as BracesSolidIcon,
  BuildingsIcon as BuildingsSolidIcon,
  CalculatorMinimalisticIcon as CalculatorMinimalisticSolidIcon,
  CameraIcon as CameraSolidIcon,
  ChatSquareIcon as ChatSquareSolidIcon,
  CheckCircleIcon as CheckCircleSolidIcon,
  CheckIcon as CheckSolidIcon,
  CheckReadIcon as CheckReadSolidIcon,
  CheckSquareIcon as CheckSquareSolidIcon,
  ChecklistIcon as ChecklistSolidIcon,
  CircleDotIcon as CircleDotSolidIcon,
  CircleIcon as CircleSolidIcon,
  ClipboardPasteIcon as ClipboardPasteSolidIcon,
  ClockCircleIcon as ClockCircleSolidIcon,
  CloseIcon as CloseSolidIcon,
  CloudIcon as CloudSolidIcon,
  CodeIcon as CodeSolidIcon,
  CoinsIcon as CoinsSolidIcon,
  Columns2Icon as Columns2SolidIcon,
  CopyIcon as CopySolidIcon,
  CrownIcon as CrownSolidIcon,
  CursorClickIcon as CursorClickSolidIcon,
  DangerCircleIcon as DangerCircleSolidIcon,
  DangerTriangleIcon as DangerTriangleSolidIcon,
  DatabaseIcon as DatabaseSolidIcon,
  DiamondIcon as DiamondSolidIcon,
  DiceIcon as DiceSolidIcon,
  DisketteIcon as DisketteSolidIcon,
  DnaIcon as DnaSolidIcon,
  DocumentTextIcon as DocumentTextSolidIcon,
  DocumentsIcon as DocumentsSolidIcon,
  DoubleAltArrowLeftIcon as DoubleAltArrowLeftSolidIcon,
  DoubleAltArrowRightIcon as DoubleAltArrowRightSolidIcon,
  DownloadIcon as DownloadSolidIcon,
  EraserIcon as EraserSolidIcon,
  EyeClosedIcon as EyeClosedSolidIcon,
  EyeIcon as EyeSolidIcon,
  FileAddIcon as FileAddSolidIcon,
  FileAudioIcon as FileAudioSolidIcon,
  FileCodeIcon as FileCodeSolidIcon,
  FileDownloadIcon as FileDownloadSolidIcon,
  FileSendIcon as FileSendSolidIcon,
  FileStackIcon as FileStackSolidIcon,
  FileTypeIcon as FileTypeSolidIcon,
  FileZipIcon as FileZipSolidIcon,
  FlaskIcon as FlaskSolidIcon,
  FolderOpenIcon as FolderOpenSolidIcon,
  FolderTreeIcon as FolderTreeSolidIcon,
  ForbiddenCircleIcon as ForbiddenCircleSolidIcon,
  FrameIcon as FrameSolidIcon,
  GalleryAddIcon as GalleryAddSolidIcon,
  GalleryIcon as GallerySolidIcon,
  GalleryWideIcon as GalleryWideSolidIcon,
  GiftIcon as GiftSolidIcon,
  GitPullRequestIcon as GitPullRequestSolidIcon,
  GlobeIcon as GlobeSolidIcon,
  Grid2x2Icon as Grid2x2SolidIcon,
  Grid3x3Icon as Grid3x3SolidIcon,
  HamburgerMenuIcon as HamburgerMenuSolidIcon,
  HashtagIcon as HashtagSolidIcon,
  HeartPulseIcon as HeartPulseSolidIcon,
  HighlighterIcon as HighlighterSolidIcon,
  HistoryIcon as HistorySolidIcon,
  InfoCircleIcon as InfoCircleSolidIcon,
  KeyIcon as KeySolidIcon,
  KeyboardIcon as KeyboardSolidIcon,
  LayersIcon as LayersSolidIcon,
  LayoutListIcon as LayoutListSolidIcon,
  LetterOpenedIcon as LetterOpenedSolidIcon,
  LightbulbIcon as LightbulbSolidIcon,
  LinkIcon as LinkSolidIcon,
  LinkMinimalisticIcon as LinkMinimalisticSolidIcon,
  ListIcon as ListSolidIcon,
  ListIndentDecreaseIcon as ListIndentDecreaseSolidIcon,
  ListIndentIncreaseIcon as ListIndentIncreaseSolidIcon,
  ListOrderedIcon as ListOrderedSolidIcon,
  ListVerticalIcon as ListVerticalSolidIcon,
  LoaderIcon as LoaderSolidIcon,
  LockIcon as LockSolidIcon,
  LogoutIcon as LogoutSolidIcon,
  MagicWand2Icon as MagicWand2SolidIcon,
  MagicWand3Icon as MagicWand3SolidIcon,
  MagnifierIcon as MagnifierSolidIcon,
  MagnifierZoomInIcon as MagnifierZoomInSolidIcon,
  MagnifierZoomOutIcon as MagnifierZoomOutSolidIcon,
  MaximizeIcon as MaximizeSolidIcon,
  MaximizeSquare2Icon as MaximizeSquare2SolidIcon,
  MedicalKitIcon as MedicalKitSolidIcon,
  MenuDotsIcon as MenuDotsSolidIcon,
  MenuDotsVerticalIcon as MenuDotsVerticalSolidIcon,
  MicrophoneIcon as MicrophoneSolidIcon,
  MinusIcon as MinusSolidIcon,
  MoveIcon as MoveSolidIcon,
  NotebookIcon as NotebookSolidIcon,
  NotesIcon as NotesSolidIcon,
  PaintBrushIcon as PaintBrushSolidIcon,
  Palette2Icon as Palette2SolidIcon,
  PaletteIcon as PaletteSolidIcon,
  PanelLeftIcon as PanelLeftSolidIcon,
  PanelRightCloseIcon as PanelRightCloseSolidIcon,
  PanelRightOpenIcon as PanelRightOpenSolidIcon,
  PanelsTopLeftIcon as PanelsTopLeftSolidIcon,
  ParagraphIcon as ParagraphSolidIcon,
  PauseIcon as PauseSolidIcon,
  Pen2Icon as Pen2SolidIcon,
  PenIcon as PenSolidIcon,
  PenNewSquareIcon as PenNewSquareSolidIcon,
  PenToolIcon as PenToolSolidIcon,
  PlayIcon as PlaySolidIcon,
  PlugCircleIcon as PlugCircleSolidIcon,
  PrinterIcon as PrinterSolidIcon,
  PulseIcon as PulseSolidIcon,
  QuestionCircleIcon as QuestionCircleSolidIcon,
  QuoteIcon as QuoteSolidIcon,
  RectangleIcon as RectangleSolidIcon,
  RefreshIcon as RefreshSolidIcon,
  RepeatIcon as RepeatSolidIcon,
  RepeatOneIcon as RepeatOneSolidIcon,
  RestartIcon as RestartSolidIcon,
  Rows3Icon as Rows3SolidIcon,
  ScissorsIcon as ScissorsSolidIcon,
  SendSquareIcon as SendSquareSolidIcon,
  SeparatorHorizontalIcon as SeparatorHorizontalSolidIcon,
  ServerIcon as ServerSolidIcon,
  SettingsIcon as SettingsSolidIcon,
  SettingsMinimalisticIcon as SettingsMinimalisticSolidIcon,
  ShieldCheckIcon as ShieldCheckSolidIcon,
  ShieldWarningIcon as ShieldWarningSolidIcon,
  ShopIcon as ShopSolidIcon,
  SquareAcademicCapIcon as SquareAcademicCapSolidIcon,
  SquareDashedIcon as SquareDashedSolidIcon,
  SquareShareLineIcon as SquareShareLineSolidIcon,
  StarIcon as StarSolidIcon,
  StarsIcon as StarsSolidIcon,
  StructureIcon as StructureSolidIcon,
  SubscriptIcon as SubscriptSolidIcon,
  SuperscriptIcon as SuperscriptSolidIcon,
  TableIcon as TableSolidIcon,
  TableMinimalisticIcon as TableMinimalisticSolidIcon,
  TestTubeIcon as TestTubeSolidIcon,
  TextAlignCenterIcon as TextAlignCenterSolidIcon,
  TextAlignLeftIcon as TextAlignLeftSolidIcon,
  TextAlignRightIcon as TextAlignRightSolidIcon,
  TextBoldIcon as TextBoldSolidIcon,
  TextCrossIcon as TextCrossSolidIcon,
  TextFieldFocusIcon as TextFieldFocusSolidIcon,
  TextFieldIcon as TextFieldSolidIcon,
  TextHeadingIcon as TextHeadingSolidIcon,
  TextItalicIcon as TextItalicSolidIcon,
  TextSelectionIcon as TextSelectionSolidIcon,
  TextSquare2Icon as TextSquare2SolidIcon,
  TextSquareIcon as TextSquareSolidIcon,
  TextUnderlineIcon as TextUnderlineSolidIcon,
  TransferHorizontalIcon as TransferHorizontalSolidIcon,
  TrashBinMinimalisticIcon as TrashBinMinimalisticSolidIcon,
  Tuning2Icon as Tuning2SolidIcon,
  UndoLeftIcon as UndoLeftSolidIcon,
  UndoRightIcon as UndoRightSolidIcon,
  UnlinkIcon as UnlinkSolidIcon,
  UploadIcon as UploadSolidIcon,
  UserCheckIcon as UserCheckSolidIcon,
  UserIcon as UserSolidIcon,
  UserPlusIcon as UserPlusSolidIcon,
  UserRoundedIcon as UserRoundedSolidIcon,
  UsersGroupRoundedIcon as UsersGroupRoundedSolidIcon,
  VerifiedCheckIcon as VerifiedCheckSolidIcon,
  WalletIcon as WalletSolidIcon,
  WaterdropIcon as WaterdropSolidIcon,
  WiFiOffIcon as WiFiOffSolidIcon,
  Widget4Icon as Widget4SolidIcon,
  Widget6Icon as Widget6SolidIcon,
  WidgetIcon as WidgetSolidIcon,
} from '@solar-icons/react/bold';

/* The glyph factory, the light/dark-shell store and the shared IconComponent
   type live in ./core. Keeping them out of this module is what lets a page
   import a few icons without dragging in the whole catalogue — see the note
   at the top of ./core.tsx. */

/* ── PencilIcon — «مداد» ────────────────────────────────────────────────
   مجموعهٔ Solar خودش مداد ندارد؛ Pen2 همان خودنویس است و در نوار ابزار
   دقیقاً مثل «قلم» دیده می‌شد. این نشان با همان شبکهٔ ۲۴px و همان زبان
   دو-تُنیِ بقیهٔ آیکن‌ها کشیده شده است: مدادی ۴۵ درجه، بدنهٔ ۵۵٪ و مغزی و
   نوکِ توپر، تا در ۲۰px هم تمیز و از خودنویس و ماژیک جدا باشد.

   هندسه در راستای محور عمودی کشیده و بعد ۴۵° چرخیده و وسط کادر تنظیم
   شده است، پس لبه‌ها روی شبکه نمی‌افتند و پله‌پله دیده نمی‌شوند. */
/* ۱٫۲× بزرگ‌تر از نقش اولیه: مقیاس حول مرکز ۱۲،۱۲ است تا مداد در همان
   ۲۲px نوار از بقیهٔ ابزارها ریزتر دیده نشود و لبه‌اش هم از کادر نزند. */
const PENCIL_TRANSFORM = 'translate(-0.67 0.68) rotate(45 12 12) translate(12 12) scale(1.2) translate(-12 -12)';

const PencilDuotoneGlyph = ({ size = 24, color = 'currentColor', ...rest }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" color={color} {...rest}>
    <g transform={PENCIL_TRANSFORM}>
      {/* بدنهٔ باریک مداد */}
      <path d="M9.4 5.4h5.2v10H9.4z" fill="currentColor" fillOpacity="0.55" />
      {/* حلقهٔ بالایی */}
      <path d="M9.4 3.4h5.2v2H9.4z" fill="currentColor" />
      {/* نوکِ تراشیده */}
      <path d="M9.4 15.4h5.2L12 22.2z" fill="currentColor" />
    </g>
  </svg>
);

const PencilSolidGlyph = ({ size = 24, color = 'currentColor', ...rest }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" color={color} {...rest}>
    <g transform={PENCIL_TRANSFORM}>
      <path d="M9.4 3.4h5.2v12H9.4z" fill="currentColor" />
      <path d="M9.4 15.4h5.2L12 22.2z" fill="currentColor" />
      {/* جداکنندهٔ حلقه در تُنِ توپر */}
      <path d="M9.4 5.4h5.2" stroke="var(--pn-surface-1, #fff)" strokeWidth="1" />
    </g>
  </svg>
);

/* the ONE icon of each route — the semantic name, never a library import */
export const AddCircleIcon = /* @__PURE__ */ icon('AddCircleIcon', AddCircleDuotoneIcon, AddCircleSolidIcon);
export const AddIcon = /* @__PURE__ */ icon('AddIcon', AddDuotoneIcon, AddSolidIcon);
export const AddSquareIcon = /* @__PURE__ */ icon('AddSquareIcon', AddSquareDuotoneIcon, AddSquareSolidIcon);
export const AlignBottomIcon = /* @__PURE__ */ icon('AlignBottomIcon', AlignBottomDuotoneIcon, AlignBottomSolidIcon);
export const AlignHorizontalSpacingIcon = /* @__PURE__ */ icon('AlignHorizontalSpacingIcon', AlignHorizontalSpacingDuotoneIcon, AlignHorizontalSpacingSolidIcon);
export const AlignTopIcon = /* @__PURE__ */ icon('AlignTopIcon', AlignTopDuotoneIcon, AlignTopSolidIcon);
export const AlignVerticalCenterIcon = /* @__PURE__ */ icon('AlignVerticalCenterIcon', AlignVerticalCenterDuotoneIcon, AlignVerticalCenterSolidIcon);
export const AltArrowDownIcon = /* @__PURE__ */ icon('AltArrowDownIcon', AltArrowDownDuotoneIcon, AltArrowDownSolidIcon);
export const AltArrowLeftIcon = /* @__PURE__ */ icon('AltArrowLeftIcon', AltArrowLeftDuotoneIcon, AltArrowLeftSolidIcon);
export const AltArrowRightIcon = /* @__PURE__ */ icon('AltArrowRightIcon', AltArrowRightDuotoneIcon, AltArrowRightSolidIcon);
export const ArrowDownIcon = /* @__PURE__ */ icon('ArrowDownIcon', ArrowDownDuotoneIcon, ArrowDownSolidIcon);
export const ArrowDownToLineIcon = /* @__PURE__ */ icon('ArrowDownToLineIcon', ArrowDownToLineDuotoneIcon, ArrowDownToLineSolidIcon);
export const ArrowLeftIcon = /* @__PURE__ */ icon('ArrowLeftIcon', ArrowLeftDuotoneIcon, ArrowLeftSolidIcon);
export const ArrowLeftUpIcon = /* @__PURE__ */ icon('ArrowLeftUpIcon', ArrowLeftUpDuotoneIcon, ArrowLeftUpSolidIcon);
export const ArrowRightIcon = /* @__PURE__ */ icon('ArrowRightIcon', ArrowRightDuotoneIcon, ArrowRightSolidIcon);
export const ArrowToDownRightIcon = /* @__PURE__ */ icon('ArrowToDownRightIcon', ArrowToDownRightDuotoneIcon, ArrowToDownRightSolidIcon);
export const ArrowUpIcon = /* @__PURE__ */ icon('ArrowUpIcon', ArrowUpDuotoneIcon, ArrowUpSolidIcon);
export const ArrowUpToLineIcon = /* @__PURE__ */ icon('ArrowUpToLineIcon', ArrowUpToLineDuotoneIcon, ArrowUpToLineSolidIcon);
export const BellIcon = /* @__PURE__ */ icon('BellIcon', BellDuotoneIcon, BellSolidIcon);
export const BillIcon = /* @__PURE__ */ icon('BillIcon', BillDuotoneIcon, BillSolidIcon);
export const BodyIcon = /* @__PURE__ */ icon('BodyIcon', BodyDuotoneIcon, BodySolidIcon);
export const BoltIcon = /* @__PURE__ */ icon('BoltIcon', BoltDuotoneIcon, BoltSolidIcon);
export const Book2Icon = /* @__PURE__ */ icon('Book2Icon', Book2DuotoneIcon, Book2SolidIcon);
export const BoxIcon = /* @__PURE__ */ icon('BoxIcon', BoxDuotoneIcon, BoxSolidIcon);
export const BracesIcon = /* @__PURE__ */ icon('BracesIcon', BracesDuotoneIcon, BracesSolidIcon);
export const BuildingsIcon = /* @__PURE__ */ icon('BuildingsIcon', BuildingsDuotoneIcon, BuildingsSolidIcon);
export const CalculatorMinimalisticIcon = /* @__PURE__ */ icon('CalculatorMinimalisticIcon', CalculatorMinimalisticDuotoneIcon, CalculatorMinimalisticSolidIcon);
export const CameraIcon = /* @__PURE__ */ icon('CameraIcon', CameraDuotoneIcon, CameraSolidIcon);
export const ChatSquareIcon = /* @__PURE__ */ icon('ChatSquareIcon', ChatSquareDuotoneIcon, ChatSquareSolidIcon);
export const CheckCircleIcon = /* @__PURE__ */ icon('CheckCircleIcon', CheckCircleDuotoneIcon, CheckCircleSolidIcon);
export const CheckIcon = /* @__PURE__ */ icon('CheckIcon', CheckDuotoneIcon, CheckSolidIcon);
export const CheckReadIcon = /* @__PURE__ */ icon('CheckReadIcon', CheckReadDuotoneIcon, CheckReadSolidIcon);
export const CheckSquareIcon = /* @__PURE__ */ icon('CheckSquareIcon', CheckSquareDuotoneIcon, CheckSquareSolidIcon);
export const ChecklistIcon = /* @__PURE__ */ icon('ChecklistIcon', ChecklistDuotoneIcon, ChecklistSolidIcon);
export const CircleDotIcon = /* @__PURE__ */ icon('CircleDotIcon', CircleDotDuotoneIcon, CircleDotSolidIcon);
export const CircleIcon = /* @__PURE__ */ icon('CircleIcon', CircleDuotoneIcon, CircleSolidIcon);
export const ClipboardPasteIcon = /* @__PURE__ */ icon('ClipboardPasteIcon', ClipboardPasteDuotoneIcon, ClipboardPasteSolidIcon);
export const ClockCircleIcon = /* @__PURE__ */ icon('ClockCircleIcon', ClockCircleDuotoneIcon, ClockCircleSolidIcon);
export const CloseIcon = /* @__PURE__ */ icon('CloseIcon', CloseDuotoneIcon, CloseSolidIcon);
export const CloudIcon = /* @__PURE__ */ icon('CloudIcon', CloudDuotoneIcon, CloudSolidIcon);
export const CodeIcon = /* @__PURE__ */ icon('CodeIcon', CodeDuotoneIcon, CodeSolidIcon);
export const CoinsIcon = /* @__PURE__ */ icon('CoinsIcon', CoinsDuotoneIcon, CoinsSolidIcon);
export const Columns2Icon = /* @__PURE__ */ icon('Columns2Icon', Columns2DuotoneIcon, Columns2SolidIcon);
export const CopyIcon = /* @__PURE__ */ icon('CopyIcon', CopyDuotoneIcon, CopySolidIcon);
export const CrownIcon = /* @__PURE__ */ icon('CrownIcon', CrownDuotoneIcon, CrownSolidIcon);
export const CursorClickIcon = /* @__PURE__ */ icon('CursorClickIcon', CursorClickDuotoneIcon, CursorClickSolidIcon);
export const DangerCircleIcon = /* @__PURE__ */ icon('DangerCircleIcon', DangerCircleDuotoneIcon, DangerCircleSolidIcon);
export const DangerTriangleIcon = /* @__PURE__ */ icon('DangerTriangleIcon', DangerTriangleDuotoneIcon, DangerTriangleSolidIcon);
export const DatabaseIcon = /* @__PURE__ */ icon('DatabaseIcon', DatabaseDuotoneIcon, DatabaseSolidIcon);
export const DiamondIcon = /* @__PURE__ */ icon('DiamondIcon', DiamondDuotoneIcon, DiamondSolidIcon);
export const DiceIcon = /* @__PURE__ */ icon('DiceIcon', DiceDuotoneIcon, DiceSolidIcon);
export const DisketteIcon = /* @__PURE__ */ icon('DisketteIcon', DisketteDuotoneIcon, DisketteSolidIcon);
export const DnaIcon = /* @__PURE__ */ icon('DnaIcon', DnaDuotoneIcon, DnaSolidIcon);
export const DocumentTextIcon = /* @__PURE__ */ icon('DocumentTextIcon', DocumentTextDuotoneIcon, DocumentTextSolidIcon);
export const DocumentsIcon = /* @__PURE__ */ icon('DocumentsIcon', DocumentsDuotoneIcon, DocumentsSolidIcon);
export const DoubleAltArrowLeftIcon = /* @__PURE__ */ icon('DoubleAltArrowLeftIcon', DoubleAltArrowLeftDuotoneIcon, DoubleAltArrowLeftSolidIcon);
export const DoubleAltArrowRightIcon = /* @__PURE__ */ icon('DoubleAltArrowRightIcon', DoubleAltArrowRightDuotoneIcon, DoubleAltArrowRightSolidIcon);
export const DownloadIcon = /* @__PURE__ */ icon('DownloadIcon', DownloadDuotoneIcon, DownloadSolidIcon);
export const EraserIcon = /* @__PURE__ */ icon('EraserIcon', EraserDuotoneIcon, EraserSolidIcon);
export const EyeClosedIcon = /* @__PURE__ */ icon('EyeClosedIcon', EyeClosedDuotoneIcon, EyeClosedSolidIcon);
export const EyeIcon = /* @__PURE__ */ icon('EyeIcon', EyeDuotoneIcon, EyeSolidIcon);
export const FileAddIcon = /* @__PURE__ */ icon('FileAddIcon', FileAddDuotoneIcon, FileAddSolidIcon);
export const FileAudioIcon = /* @__PURE__ */ icon('FileAudioIcon', FileAudioDuotoneIcon, FileAudioSolidIcon);
export const FileCodeIcon = /* @__PURE__ */ icon('FileCodeIcon', FileCodeDuotoneIcon, FileCodeSolidIcon);
export const FileDownloadIcon = /* @__PURE__ */ icon('FileDownloadIcon', FileDownloadDuotoneIcon, FileDownloadSolidIcon);
export const FileSendIcon = /* @__PURE__ */ icon('FileSendIcon', FileSendDuotoneIcon, FileSendSolidIcon);
export const FileStackIcon = /* @__PURE__ */ icon('FileStackIcon', FileStackDuotoneIcon, FileStackSolidIcon);
export const FileTypeIcon = /* @__PURE__ */ icon('FileTypeIcon', FileTypeDuotoneIcon, FileTypeSolidIcon);
export const FileZipIcon = /* @__PURE__ */ icon('FileZipIcon', FileZipDuotoneIcon, FileZipSolidIcon);
export const FlaskIcon = /* @__PURE__ */ icon('FlaskIcon', FlaskDuotoneIcon, FlaskSolidIcon);
export const FolderOpenIcon = /* @__PURE__ */ icon('FolderOpenIcon', FolderOpenDuotoneIcon, FolderOpenSolidIcon);
export const FolderTreeIcon = /* @__PURE__ */ icon('FolderTreeIcon', FolderTreeDuotoneIcon, FolderTreeSolidIcon);
export const ForbiddenCircleIcon = /* @__PURE__ */ icon('ForbiddenCircleIcon', ForbiddenCircleDuotoneIcon, ForbiddenCircleSolidIcon);
export const FrameIcon = /* @__PURE__ */ icon('FrameIcon', FrameDuotoneIcon, FrameSolidIcon);
export const GalleryAddIcon = /* @__PURE__ */ icon('GalleryAddIcon', GalleryAddDuotoneIcon, GalleryAddSolidIcon);
export const GalleryIcon = /* @__PURE__ */ icon('GalleryIcon', GalleryDuotoneIcon, GallerySolidIcon);
export const GalleryWideIcon = /* @__PURE__ */ icon('GalleryWideIcon', GalleryWideDuotoneIcon, GalleryWideSolidIcon);
export const GiftIcon = /* @__PURE__ */ icon('GiftIcon', GiftDuotoneIcon, GiftSolidIcon);
export const GitPullRequestIcon = /* @__PURE__ */ icon('GitPullRequestIcon', GitPullRequestDuotoneIcon, GitPullRequestSolidIcon);
export const GlobeIcon = /* @__PURE__ */ icon('GlobeIcon', GlobeDuotoneIcon, GlobeSolidIcon);
export const Grid2x2Icon = /* @__PURE__ */ icon('Grid2x2Icon', Grid2x2DuotoneIcon, Grid2x2SolidIcon);
export const Grid3x3Icon = /* @__PURE__ */ icon('Grid3x3Icon', Grid3x3DuotoneIcon, Grid3x3SolidIcon);
export const HamburgerMenuIcon = /* @__PURE__ */ icon('HamburgerMenuIcon', HamburgerMenuDuotoneIcon, HamburgerMenuSolidIcon);
export const HashtagIcon = /* @__PURE__ */ icon('HashtagIcon', HashtagDuotoneIcon, HashtagSolidIcon);
export const HeartPulseIcon = /* @__PURE__ */ icon('HeartPulseIcon', HeartPulseDuotoneIcon, HeartPulseSolidIcon);
export const HighlighterIcon = /* @__PURE__ */ icon('HighlighterIcon', HighlighterDuotoneIcon, HighlighterSolidIcon);
export const HistoryIcon = /* @__PURE__ */ icon('HistoryIcon', HistoryDuotoneIcon, HistorySolidIcon);
export const InfoCircleIcon = /* @__PURE__ */ icon('InfoCircleIcon', InfoCircleDuotoneIcon, InfoCircleSolidIcon);
export const KeyIcon = /* @__PURE__ */ icon('KeyIcon', KeyDuotoneIcon, KeySolidIcon);
export const KeyboardIcon = /* @__PURE__ */ icon('KeyboardIcon', KeyboardDuotoneIcon, KeyboardSolidIcon);
export const LayersIcon = /* @__PURE__ */ icon('LayersIcon', LayersDuotoneIcon, LayersSolidIcon);
export const LayoutListIcon = /* @__PURE__ */ icon('LayoutListIcon', LayoutListDuotoneIcon, LayoutListSolidIcon);
export const LetterOpenedIcon = /* @__PURE__ */ icon('LetterOpenedIcon', LetterOpenedDuotoneIcon, LetterOpenedSolidIcon);
export const LightbulbIcon = /* @__PURE__ */ icon('LightbulbIcon', LightbulbDuotoneIcon, LightbulbSolidIcon);
export const LinkIcon = /* @__PURE__ */ icon('LinkIcon', LinkDuotoneIcon, LinkSolidIcon);
export const LinkMinimalisticIcon = /* @__PURE__ */ icon('LinkMinimalisticIcon', LinkMinimalisticDuotoneIcon, LinkMinimalisticSolidIcon);
export const ListIcon = /* @__PURE__ */ icon('ListIcon', ListDuotoneIcon, ListSolidIcon);
export const ListIndentDecreaseIcon = /* @__PURE__ */ icon('ListIndentDecreaseIcon', ListIndentDecreaseDuotoneIcon, ListIndentDecreaseSolidIcon);
export const ListIndentIncreaseIcon = /* @__PURE__ */ icon('ListIndentIncreaseIcon', ListIndentIncreaseDuotoneIcon, ListIndentIncreaseSolidIcon);
export const ListOrderedIcon = /* @__PURE__ */ icon('ListOrderedIcon', ListOrderedDuotoneIcon, ListOrderedSolidIcon);
export const ListVerticalIcon = /* @__PURE__ */ icon('ListVerticalIcon', ListVerticalDuotoneIcon, ListVerticalSolidIcon);
export const LoaderIcon = /* @__PURE__ */ icon('LoaderIcon', LoaderDuotoneIcon, LoaderSolidIcon);
export const LockIcon = /* @__PURE__ */ icon('LockIcon', LockDuotoneIcon, LockSolidIcon);
export const LogoutIcon = /* @__PURE__ */ icon('LogoutIcon', LogoutDuotoneIcon, LogoutSolidIcon);
export const MagicWand2Icon = /* @__PURE__ */ icon('MagicWand2Icon', MagicWand2DuotoneIcon, MagicWand2SolidIcon);
export const MagicWand3Icon = /* @__PURE__ */ icon('MagicWand3Icon', MagicWand3DuotoneIcon, MagicWand3SolidIcon);
export const MagnifierIcon = /* @__PURE__ */ icon('MagnifierIcon', MagnifierDuotoneIcon, MagnifierSolidIcon);
export const MagnifierZoomInIcon = /* @__PURE__ */ icon('MagnifierZoomInIcon', MagnifierZoomInDuotoneIcon, MagnifierZoomInSolidIcon);
export const MagnifierZoomOutIcon = /* @__PURE__ */ icon('MagnifierZoomOutIcon', MagnifierZoomOutDuotoneIcon, MagnifierZoomOutSolidIcon);
export const MaximizeIcon = /* @__PURE__ */ icon('MaximizeIcon', MaximizeDuotoneIcon, MaximizeSolidIcon);
export const MaximizeSquare2Icon = /* @__PURE__ */ icon('MaximizeSquare2Icon', MaximizeSquare2DuotoneIcon, MaximizeSquare2SolidIcon);
export const MedicalKitIcon = /* @__PURE__ */ icon('MedicalKitIcon', MedicalKitDuotoneIcon, MedicalKitSolidIcon);
export const MenuDotsIcon = /* @__PURE__ */ icon('MenuDotsIcon', MenuDotsDuotoneIcon, MenuDotsSolidIcon);
export const MenuDotsVerticalIcon = /* @__PURE__ */ icon('MenuDotsVerticalIcon', MenuDotsVerticalDuotoneIcon, MenuDotsVerticalSolidIcon);
export const MicrophoneIcon = /* @__PURE__ */ icon('MicrophoneIcon', MicrophoneDuotoneIcon, MicrophoneSolidIcon);
export const MinusIcon = /* @__PURE__ */ icon('MinusIcon', MinusDuotoneIcon, MinusSolidIcon);
export const MoveIcon = /* @__PURE__ */ icon('MoveIcon', MoveDuotoneIcon, MoveSolidIcon);
export const NotebookIcon = /* @__PURE__ */ icon('NotebookIcon', NotebookDuotoneIcon, NotebookSolidIcon);
export const NotesIcon = /* @__PURE__ */ icon('NotesIcon', NotesDuotoneIcon, NotesSolidIcon);
export const PaintBrushIcon = /* @__PURE__ */ icon('PaintBrushIcon', PaintBrushDuotoneIcon, PaintBrushSolidIcon);
export const Palette2Icon = /* @__PURE__ */ icon('Palette2Icon', Palette2DuotoneIcon, Palette2SolidIcon);
export const PaletteIcon = /* @__PURE__ */ icon('PaletteIcon', PaletteDuotoneIcon, PaletteSolidIcon);
export const PanelLeftIcon = /* @__PURE__ */ icon('PanelLeftIcon', PanelLeftDuotoneIcon, PanelLeftSolidIcon);
export const PanelRightCloseIcon = /* @__PURE__ */ icon('PanelRightCloseIcon', PanelRightCloseDuotoneIcon, PanelRightCloseSolidIcon);
export const PanelRightOpenIcon = /* @__PURE__ */ icon('PanelRightOpenIcon', PanelRightOpenDuotoneIcon, PanelRightOpenSolidIcon);
export const PanelsTopLeftIcon = /* @__PURE__ */ icon('PanelsTopLeftIcon', PanelsTopLeftDuotoneIcon, PanelsTopLeftSolidIcon);
export const ParagraphIcon = /* @__PURE__ */ icon('ParagraphIcon', ParagraphDuotoneIcon, ParagraphSolidIcon);
export const PauseIcon = /* @__PURE__ */ icon('PauseIcon', PauseDuotoneIcon, PauseSolidIcon);
export const PencilIcon = /* @__PURE__ */ icon('PencilIcon', PencilDuotoneGlyph, PencilSolidGlyph);
export const Pen2Icon = /* @__PURE__ */ icon('Pen2Icon', Pen2DuotoneIcon, Pen2SolidIcon);
export const PenIcon = /* @__PURE__ */ icon('PenIcon', PenDuotoneIcon, PenSolidIcon);
export const PenNewSquareIcon = /* @__PURE__ */ icon('PenNewSquareIcon', PenNewSquareDuotoneIcon, PenNewSquareSolidIcon);
export const PenToolIcon = /* @__PURE__ */ icon('PenToolIcon', PenToolDuotoneIcon, PenToolSolidIcon);
export const PlayIcon = /* @__PURE__ */ icon('PlayIcon', PlayDuotoneIcon, PlaySolidIcon);
export const PlugCircleIcon = /* @__PURE__ */ icon('PlugCircleIcon', PlugCircleDuotoneIcon, PlugCircleSolidIcon);
export const PrinterIcon = /* @__PURE__ */ icon('PrinterIcon', PrinterDuotoneIcon, PrinterSolidIcon);
export const PulseIcon = /* @__PURE__ */ icon('PulseIcon', PulseDuotoneIcon, PulseSolidIcon);
export const QuestionCircleIcon = /* @__PURE__ */ icon('QuestionCircleIcon', QuestionCircleDuotoneIcon, QuestionCircleSolidIcon);
export const QuoteIcon = /* @__PURE__ */ icon('QuoteIcon', QuoteDuotoneIcon, QuoteSolidIcon);
export const RectangleIcon = /* @__PURE__ */ icon('RectangleIcon', RectangleDuotoneIcon, RectangleSolidIcon);
export const RefreshIcon = /* @__PURE__ */ icon('RefreshIcon', RefreshDuotoneIcon, RefreshSolidIcon);
export const RepeatIcon = /* @__PURE__ */ icon('RepeatIcon', RepeatDuotoneIcon, RepeatSolidIcon);
export const RepeatOneIcon = /* @__PURE__ */ icon('RepeatOneIcon', RepeatOneDuotoneIcon, RepeatOneSolidIcon);
export const RestartIcon = /* @__PURE__ */ icon('RestartIcon', RestartDuotoneIcon, RestartSolidIcon);
export const Rows3Icon = /* @__PURE__ */ icon('Rows3Icon', Rows3DuotoneIcon, Rows3SolidIcon);
export const ScissorsIcon = /* @__PURE__ */ icon('ScissorsIcon', ScissorsDuotoneIcon, ScissorsSolidIcon);
export const SendSquareIcon = /* @__PURE__ */ icon('SendSquareIcon', SendSquareDuotoneIcon, SendSquareSolidIcon);
export const SeparatorHorizontalIcon = /* @__PURE__ */ icon('SeparatorHorizontalIcon', SeparatorHorizontalDuotoneIcon, SeparatorHorizontalSolidIcon);
export const ServerIcon = /* @__PURE__ */ icon('ServerIcon', ServerDuotoneIcon, ServerSolidIcon);
export const SettingsIcon = /* @__PURE__ */ icon('SettingsIcon', SettingsDuotoneIcon, SettingsSolidIcon);
export const SettingsMinimalisticIcon = /* @__PURE__ */ icon('SettingsMinimalisticIcon', SettingsMinimalisticDuotoneIcon, SettingsMinimalisticSolidIcon);
export const ShieldCheckIcon = /* @__PURE__ */ icon('ShieldCheckIcon', ShieldCheckDuotoneIcon, ShieldCheckSolidIcon);
export const ShieldWarningIcon = /* @__PURE__ */ icon('ShieldWarningIcon', ShieldWarningDuotoneIcon, ShieldWarningSolidIcon);
export const ShopIcon = /* @__PURE__ */ icon('ShopIcon', ShopDuotoneIcon, ShopSolidIcon);
export const SquareAcademicCapIcon = /* @__PURE__ */ icon('SquareAcademicCapIcon', SquareAcademicCapDuotoneIcon, SquareAcademicCapSolidIcon);
export const SquareDashedIcon = /* @__PURE__ */ icon('SquareDashedIcon', SquareDashedDuotoneIcon, SquareDashedSolidIcon);
export const SquareShareLineIcon = /* @__PURE__ */ icon('SquareShareLineIcon', SquareShareLineDuotoneIcon, SquareShareLineSolidIcon);
export const StarIcon = /* @__PURE__ */ icon('StarIcon', StarDuotoneIcon, StarSolidIcon);
export const StarsIcon = /* @__PURE__ */ icon('StarsIcon', StarsDuotoneIcon, StarsSolidIcon);
export const StructureIcon = /* @__PURE__ */ icon('StructureIcon', StructureDuotoneIcon, StructureSolidIcon);
export const SubscriptIcon = /* @__PURE__ */ icon('SubscriptIcon', SubscriptDuotoneIcon, SubscriptSolidIcon);
export const SuperscriptIcon = /* @__PURE__ */ icon('SuperscriptIcon', SuperscriptDuotoneIcon, SuperscriptSolidIcon);
export const TableIcon = /* @__PURE__ */ icon('TableIcon', TableDuotoneIcon, TableSolidIcon);
export const TableMinimalisticIcon = /* @__PURE__ */ icon('TableMinimalisticIcon', TableMinimalisticDuotoneIcon, TableMinimalisticSolidIcon);
export const TestTubeIcon = /* @__PURE__ */ icon('TestTubeIcon', TestTubeDuotoneIcon, TestTubeSolidIcon);
export const TextAlignCenterIcon = /* @__PURE__ */ icon('TextAlignCenterIcon', TextAlignCenterDuotoneIcon, TextAlignCenterSolidIcon);
export const TextAlignLeftIcon = /* @__PURE__ */ icon('TextAlignLeftIcon', TextAlignLeftDuotoneIcon, TextAlignLeftSolidIcon);
export const TextAlignRightIcon = /* @__PURE__ */ icon('TextAlignRightIcon', TextAlignRightDuotoneIcon, TextAlignRightSolidIcon);
export const TextBoldIcon = /* @__PURE__ */ icon('TextBoldIcon', TextBoldDuotoneIcon, TextBoldSolidIcon);
export const TextCrossIcon = /* @__PURE__ */ icon('TextCrossIcon', TextCrossDuotoneIcon, TextCrossSolidIcon);
export const TextFieldFocusIcon = /* @__PURE__ */ icon('TextFieldFocusIcon', TextFieldFocusDuotoneIcon, TextFieldFocusSolidIcon);
export const TextFieldIcon = /* @__PURE__ */ icon('TextFieldIcon', TextFieldDuotoneIcon, TextFieldSolidIcon);
export const TextHeadingIcon = /* @__PURE__ */ icon('TextHeadingIcon', TextHeadingDuotoneIcon, TextHeadingSolidIcon);
export const TextItalicIcon = /* @__PURE__ */ icon('TextItalicIcon', TextItalicDuotoneIcon, TextItalicSolidIcon);
export const TextSelectionIcon = /* @__PURE__ */ icon('TextSelectionIcon', TextSelectionDuotoneIcon, TextSelectionSolidIcon);
export const TextSquare2Icon = /* @__PURE__ */ icon('TextSquare2Icon', TextSquare2DuotoneIcon, TextSquare2SolidIcon);
export const TextSquareIcon = /* @__PURE__ */ icon('TextSquareIcon', TextSquareDuotoneIcon, TextSquareSolidIcon);
export const TextUnderlineIcon = /* @__PURE__ */ icon('TextUnderlineIcon', TextUnderlineDuotoneIcon, TextUnderlineSolidIcon);
export const TransferHorizontalIcon = /* @__PURE__ */ icon('TransferHorizontalIcon', TransferHorizontalDuotoneIcon, TransferHorizontalSolidIcon);
export const TrashBinMinimalisticIcon = /* @__PURE__ */ icon('TrashBinMinimalisticIcon', TrashBinMinimalisticDuotoneIcon, TrashBinMinimalisticSolidIcon);
export const Tuning2Icon = /* @__PURE__ */ icon('Tuning2Icon', Tuning2DuotoneIcon, Tuning2SolidIcon);
export const UndoLeftIcon = /* @__PURE__ */ icon('UndoLeftIcon', UndoLeftDuotoneIcon, UndoLeftSolidIcon);
export const UndoRightIcon = /* @__PURE__ */ icon('UndoRightIcon', UndoRightDuotoneIcon, UndoRightSolidIcon);
export const UnlinkIcon = /* @__PURE__ */ icon('UnlinkIcon', UnlinkDuotoneIcon, UnlinkSolidIcon);
export const UploadIcon = /* @__PURE__ */ icon('UploadIcon', UploadDuotoneIcon, UploadSolidIcon);
export const UserCheckIcon = /* @__PURE__ */ icon('UserCheckIcon', UserCheckDuotoneIcon, UserCheckSolidIcon);
export const UserIcon = /* @__PURE__ */ icon('UserIcon', UserDuotoneIcon, UserSolidIcon);
export const UserPlusIcon = /* @__PURE__ */ icon('UserPlusIcon', UserPlusDuotoneIcon, UserPlusSolidIcon);
export const UserRoundedIcon = /* @__PURE__ */ icon('UserRoundedIcon', UserRoundedDuotoneIcon, UserRoundedSolidIcon);
export const UsersGroupRoundedIcon = /* @__PURE__ */ icon('UsersGroupRoundedIcon', UsersGroupRoundedDuotoneIcon, UsersGroupRoundedSolidIcon);
export const VerifiedCheckIcon = /* @__PURE__ */ icon('VerifiedCheckIcon', VerifiedCheckDuotoneIcon, VerifiedCheckSolidIcon);
export const WalletIcon = /* @__PURE__ */ icon('WalletIcon', WalletDuotoneIcon, WalletSolidIcon);
export const WaterdropIcon = /* @__PURE__ */ icon('WaterdropIcon', WaterdropDuotoneIcon, WaterdropSolidIcon);
export const WiFiOffIcon = /* @__PURE__ */ icon('WiFiOffIcon', WiFiOffDuotoneIcon, WiFiOffSolidIcon);
export const Widget4Icon = /* @__PURE__ */ icon('Widget4Icon', Widget4DuotoneIcon, Widget4SolidIcon);
export const Widget6Icon = /* @__PURE__ */ icon('Widget6Icon', Widget6DuotoneIcon, Widget6SolidIcon);
export const WidgetIcon = /* @__PURE__ */ icon('WidgetIcon', WidgetDuotoneIcon, WidgetSolidIcon);

/* Selected-state counterparts — always the solid cut, in both themes */
export const CrownBoldIcon = CrownSolidIcon;
export const DocumentTextBoldIcon = DocumentTextSolidIcon;
export const FolderOpenBoldIcon = FolderOpenSolidIcon;
export const PenBoldIcon = PenSolidIcon;
export const SettingsBoldIcon = SettingsSolidIcon;
export const ShieldCheckBoldIcon = ShieldCheckSolidIcon;
export const ShopBoldIcon = ShopSolidIcon;
export const StarBoldIcon = StarSolidIcon;
export const StarsBoldIcon = StarsSolidIcon;
export const TrashBinMinimalisticBoldIcon = TrashBinMinimalisticSolidIcon;
export const UsersGroupRoundedBoldIcon = UsersGroupRoundedSolidIcon;
export const WidgetBoldIcon = WidgetSolidIcon;

/**
 * App-wide icon defaults. Icons inherit through CSS custom properties, so
 * changing a value here re-themes every icon without re-rendering them.
 * Size 22px is the app default; the duotone body sits at 0.6 on the light
 * shell (the dark shell uses the solid cut, which ignores both values).
 */
export function IconProvider({ children }: { children: ReactNode }) {
  return (
    <SolarProvider size={22} strokeWidth={2} secondaryOpacity={0.6}>
      {children}
    </SolarProvider>
  );
}
