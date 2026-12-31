import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { BoldIcon } from '@heroicons-animated/react/bold';
import { BookOpenIcon } from '@heroicons-animated/react/book-open';
import { CheckIcon } from '@heroicons-animated/react/check';
import { ChevronUpDownIcon } from '@heroicons-animated/react/chevron-up-down';
import { CodeBracketIcon } from '@heroicons-animated/react/code-bracket';
import { DocumentDuplicateIcon } from '@heroicons-animated/react/document-duplicate';
import { ArrowDownTrayIcon } from '@heroicons-animated/react/arrow-down-tray';
import { EllipsisHorizontalIcon } from '@heroicons-animated/react/ellipsis-horizontal';
import { ClockIcon } from '@heroicons-animated/react/clock';
import { CodeBracketSquareIcon } from '@heroicons-animated/react/code-bracket-square';
import { DocumentArrowDownIcon } from '@heroicons-animated/react/document-arrow-down';
import { DocumentPlusIcon } from '@heroicons-animated/react/document-plus';
import { DocumentTextIcon } from '@heroicons-animated/react/document-text';
import { DocumentArrowUpIcon } from '@heroicons-animated/react/document-arrow-up';
import { FolderIcon } from '@heroicons-animated/react/folder';
import { FolderOpenIcon } from '@heroicons-animated/react/folder-open';
import { FolderPlusIcon } from '@heroicons-animated/react/folder-plus';
import { H1Icon } from '@heroicons-animated/react/h1';
import { H2Icon } from '@heroicons-animated/react/h2';
import { H3Icon } from '@heroicons-animated/react/h3';
import { PaintBrushIcon } from '@heroicons-animated/react/paint-brush';
import { ItalicIcon } from '@heroicons-animated/react/italic';
import { LightBulbIcon } from '@heroicons-animated/react/light-bulb';
import { LinkIcon } from '@heroicons-animated/react/link';
import { LinkSlashIcon } from '@heroicons-animated/react/link-slash';
import { ListBulletIcon } from '@heroicons-animated/react/list-bullet';
import { NumberedListIcon } from '@heroicons-animated/react/numbered-list';
import { QueueListIcon } from '@heroicons-animated/react/queue-list';
import { EnvelopeIcon } from '@heroicons-animated/react/envelope';
import { ArrowsPointingOutIcon } from '@heroicons-animated/react/arrows-pointing-out';
import { MegaphoneIcon } from '@heroicons-animated/react/megaphone';
import { MinusIcon } from '@heroicons-animated/react/minus';
import { ComputerDesktopIcon } from '@heroicons-animated/react/computer-desktop';
import { MoonIcon } from '@heroicons-animated/react/moon';
import { ArrowLongDownIcon } from '@heroicons-animated/react/arrow-long-down';
import { ArrowLongUpIcon } from '@heroicons-animated/react/arrow-long-up';
import { PencilIcon } from '@heroicons-animated/react/pencil';
import { EyeDropperIcon } from '@heroicons-animated/react/eye-dropper';
import { SwatchIcon } from '@heroicons-animated/react/swatch';
import { ViewColumnsIcon } from '@heroicons-animated/react/view-columns';
import { PlusIcon } from '@heroicons-animated/react/plus';
import { PrinterIcon } from '@heroicons-animated/react/printer';
import { ArrowUturnRightIcon } from '@heroicons-animated/react/arrow-uturn-right';
import { DocumentCheckIcon } from '@heroicons-animated/react/document-check';
import { MagnifyingGlassIcon } from '@heroicons-animated/react/magnifying-glass';
import { FaceSmileIcon } from '@heroicons-animated/react/face-smile';
import { ClipboardDocumentCheckIcon } from '@heroicons-animated/react/clipboard-document-check';
import { PencilSquareIcon } from '@heroicons-animated/react/pencil-square';
import { StrikethroughIcon } from '@heroicons-animated/react/strikethrough';
import { SunIcon } from '@heroicons-animated/react/sun';
import { TableCellsIcon } from '@heroicons-animated/react/table-cells';
import { TrashIcon } from '@heroicons-animated/react/trash';
import { UnderlineIcon } from '@heroicons-animated/react/underline';
import { ArrowUturnLeftIcon } from '@heroicons-animated/react/arrow-uturn-left';
import { LanguageIcon } from '@heroicons-animated/react/language';
// Keep precise glyphs for specialist actions missing from the animated set.
export { Pin, PinOff, History, Timer, Target, Bot, SendHorizontal, Maximize, Minimize, Library, RotateCcw, Command as CommandIcon, CornerDownLeft, AlignCenter, AlignJustify, AlignLeft, AlignRight, BetweenHorizontalStart, CaseSensitive, Columns2, Columns3, Columns4, Eraser, GripVertical, Heading4, Heading5, Heading6, IndentDecrease, IndentIncrease, LoaderCircle, PanelTop, Quote, RemoveFormatting, Rows3, Sigma, Sparkles, SquareCheckBig, Subscript, Superscript, TableCellsMerge, TableCellsSplit, TextCursorInput, TextQuote, Type, WrapText } from 'lucide-react';

// Trigger from the whole target, including its label and keyboard focus.
function animated(Glyph) {
  return memo(function Icon({ size = 18, color, className = '' }) {
    const animation = useRef(null);
    const element = useRef(null);
    useEffect(() => {
      const target = element.current.closest('button, a, label');
      if (!target) return;
      let playing = false;
      const begin = () => {
        if (playing || target.disabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        playing = true;
        animation.current?.startAnimation();
      };
      const end = () => {
        if (playing) animation.current?.stopAnimation();
        playing = false;
      };
      const events = { pointerenter: begin, pointerleave: end, focus: begin, blur: end };
      for (const [event, fn] of Object.entries(events)) target.addEventListener(event, fn);
      return () => {
        for (const [event, fn] of Object.entries(events)) target.removeEventListener(event, fn);
      };
    }, []);
    return <div ref={element} className={'glyph ' + className} aria-hidden="true" style={{ color }}>
      <Glyph ref={animation} size={size} />
    </div>;
  });
}

// Arrows, chevrons and close are stroke morphs (same 1.75 stroke system as
// Morph below): state changes spring between rod configurations.
function morphIcon(state) {
  return memo(function Icon({ size = 18, color, className = '' }) {
    return (
      <div className={'glyph ' + className} aria-hidden="true" style={{ color }}>
        <Morph state={state} size={size} />
      </div>
    );
  });
}
export const ArrowDown = morphIcon('arrowDown');
export const ArrowLeft = morphIcon('arrowLeft');
export const ArrowRight = morphIcon('arrowRight');
export const ArrowUp = morphIcon('arrowUp');
export const Bold = animated(BoldIcon);
export const BookOpen = animated(BookOpenIcon);
export const Check = animated(CheckIcon);
export const ChevronDown = morphIcon('chevDown');
export const ChevronRight = morphIcon('chevRight');
export const ChevronUp = morphIcon('chevUp');
export const ChevronsUpDown = animated(ChevronUpDownIcon);
export const Code = animated(CodeBracketIcon);
export const CodeXml = animated(CodeBracketIcon);
export const Copy = animated(DocumentDuplicateIcon);
export const Download = animated(ArrowDownTrayIcon);
export const Ellipsis = animated(EllipsisHorizontalIcon);
export const FileClock = animated(ClockIcon);
export const FileCode2 = animated(CodeBracketSquareIcon);
export const FileDown = animated(DocumentArrowDownIcon);
export const FilePlus2 = animated(DocumentPlusIcon);
export const FileText = animated(DocumentTextIcon);
export const FileUp = animated(DocumentArrowUpIcon);
export const Folder = animated(FolderIcon);
export const FolderOpen = animated(FolderOpenIcon);
export const FolderPlus = animated(FolderPlusIcon);
export const Heading1 = animated(H1Icon);
export const Heading2 = animated(H2Icon);
export const Heading3 = animated(H3Icon);
export const Highlighter = animated(PaintBrushIcon);
export const Italic = animated(ItalicIcon);
export const Lightbulb = animated(LightBulbIcon);
export const Link2 = animated(LinkIcon);
export const Link2Off = animated(LinkSlashIcon);
export const List = animated(ListBulletIcon);
export const ListOrdered = animated(NumberedListIcon);
export const ListTree = animated(QueueListIcon);
export const Mail = animated(EnvelopeIcon);
export const Maximize2 = animated(ArrowsPointingOutIcon);
export const Megaphone = animated(MegaphoneIcon);
export const Minus = animated(MinusIcon);
export const Monitor = animated(ComputerDesktopIcon);
export const Moon = animated(MoonIcon);
export const MoveDown = animated(ArrowLongDownIcon);
export const MoveUp = animated(ArrowLongUpIcon);
export const NotebookPen = animated(PencilIcon);
export const PaintBucket = animated(EyeDropperIcon);
export const Palette = animated(SwatchIcon);
export const PanelLeft = animated(ViewColumnsIcon);
export const Plus = animated(PlusIcon);
export const Printer = animated(PrinterIcon);
export const Redo2 = animated(ArrowUturnRightIcon);
export const Save = animated(DocumentCheckIcon);
export const Search = animated(MagnifyingGlassIcon);
export const Smile = animated(FaceSmileIcon);
export const SpellCheck = animated(ClipboardDocumentCheckIcon);
export const SquarePen = animated(PencilSquareIcon);
export const Strikethrough = animated(StrikethroughIcon);
export const Sun = animated(SunIcon);
export const Table2 = animated(TableCellsIcon);
export const Trash2 = animated(TrashIcon);
export const Underline = animated(UnderlineIcon);
export const Undo2 = animated(ArrowUturnLeftIcon);
export const WholeWord = animated(LanguageIcon);
export const X = morphIcon('close');

// Stroke morphs (icon-morphs): three rods on a 24 grid; each rod moves its
// centre, angle and length on a critically damped spring (320 ms), so the
// weight never thins mid-turn. Unused rods shrink to zero length.
const RODS = {
  menu:  [[12, 7, 14, 0], [12, 12, 14, 0], [12, 17, 14, 0]],
  close: [[12, 12, 16, 45], [12, 12, 16, -45], [12, 12, 0, 0]],
  plus:  [[12, 12, 14, 0], [12, 12, 14, 90], [12, 12, 0, 0]],
  minus: [[12, 12, 14, 0], [12, 12, 0, 90], [12, 12, 0, 0]],
  check: [[8.5, 12.5, 7, 45], [14.5, 10, 12, -45], [12, 12, 0, 0]],
  send:  [[12, 12, 14, 0], [16.5, 9.5, 7.1, 45], [16.5, 14.5, 7.1, -45]],
  arrowRight: [[12, 12, 14, 0], [16.5, 9, 6, 45], [16.5, 15, 6, -45]],
  chevDown: [[9, 10, 7, 45], [15, 10, 7, -45], [12, 12, 0, 0]],
  chevUp: [[9, 14, 7, -45], [15, 14, 7, 45], [12, 12, 0, 0]],
  chevRight: [[10, 9, 8.5, 45], [10, 15, 8.5, -45], [12, 12, 0, 0]],
  arrowLeft: [[12, 12, 14, 0], [9.5, 10.5, 6, 31], [9.5, 13.5, 6, -31]],
  arrowUp: [[12, 12, 14, 90], [10.5, 9.5, 6, 59], [13.5, 9.5, 6, 121]],
  arrowDown: [[12, 12, 14, 90], [10.5, 14.5, 6, -59], [13.5, 14.5, 6, 59]],
};
const rodEnds = ([x, y, len, deg]) => {
  const a = (deg * Math.PI) / 180, dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
  return [x - dx, y - dy, x + dx, y + dy];
};
const SPRING = (t) => 1 - (1 + 9.2 * t) * Math.exp(-9.2 * t);
export function Morph({ state = 'menu', size = 18, className = '' }) {
  const lines = useRef([]);
  const prev = useRef(state);
  useLayoutEffect(() => {
    const from = RODS[prev.current] || RODS.menu, to = RODS[state] || RODS.menu;
    prev.current = state;
    const els = lines.current.filter(Boolean);
    const draw = (f) => els.forEach((el, i) => {
      const [fx, fy, fl, fa] = from[i], [tx, ty, tl, ta] = to[i];
      let da = ta - fa; while (da > 90) da -= 180; while (da < -90) da += 180;
      const [x1, y1, x2, y2] = rodEnds([fx + (tx - fx) * f, fy + (ty - fy) * f, fl + (tl - fl) * f, fa + da * f]);
      el.setAttribute('x1', x1.toFixed(2)); el.setAttribute('y1', y1.toFixed(2));
      el.setAttribute('x2', x2.toFixed(2)); el.setAttribute('y2', y2.toFixed(2));
    });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(1); return; }
    let raf; const t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / 320);
      draw(SPRING(t));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state]);
  return (
    <svg className={'morph ' + className} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
      {(RODS[state] || RODS.menu).map((rod, i) => {
        const [x1, y1, x2, y2] = rodEnds(rod);
        return <line key={i} ref={(el) => { lines.current[i] = el; }} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
    </svg>
  );
}
