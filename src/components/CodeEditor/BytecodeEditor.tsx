import React, { useState } from 'react';
import { AlertTriangle, Check, Save, Trash2 } from 'lucide-react';
import { useRuntime } from '../../context/RuntimeContext';

export const BytecodeEditor: React.FC = () => {
  const {
    sourceCode,
    setSourceCode,
    parseResult,
    compileSource,
    snapshot,
    savedPrograms,
    saveCustomProgram,
    loadCustomProgram,
    deleteCustomProgram,
  } = useRuntime();

  const [saveName, setSaveName] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  const lines = sourceCode.split(/\r?\n/);
  const activeInstruction = parseResult.instructions[snapshot.pc];
  const nextLineNumber =
    snapshot.status !== 'HALTED' && snapshot.status !== 'ERROR' && activeInstruction
      ? activeInstruction.lineNumber
      : null;

  const errorByLine = new Map<number, string>();
  for (const err of parseResult.errors) {
    errorByLine.set(err.lineNumber, err.message);
  }

  const handleSave = () => {
    saveCustomProgram(saveName || `Custom Sketch ${savedPrograms.length + 1}`, sourceCode);
    setSaveName('');
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1500);
  };

  return (
    <div className="bg-[#11151C] border border-slate-800/80 rounded-lg flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-white">Bytecode Source</span>
          <span className="text-slate-600">·</span>
          <span className="font-mono text-slate-400 tabular-nums">
            {parseResult.instructions.length} instructions
          </span>
          {nextLineNumber !== null && (
            <>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-cyan-400 tabular-nums">
                Next PC line {nextLineNumber}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => compileSource(sourceCode)}
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors whitespace-nowrap"
          >
            Compile & Load
          </button>
        </div>
      </div>

      {/* Line-numbered execution gutter + editor */}
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-800/80">
        {/* Editable Textarea */}
        <div className="flex flex-col">
          <div className="px-3 py-1.5 bg-[#0D1015] border-b border-slate-800/60 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Editor</span>
            <span>Edit instructions and click Compile & Load</span>
          </div>
          <textarea
            value={sourceCode}
            onChange={(e) => setSourceCode(e.target.value)}
            spellCheck={false}
            aria-label="Bytecode program editor"
            className="w-full h-80 bg-[#090B0E] text-slate-200 font-mono text-xs leading-6 p-3 focus:outline-none resize-none"
          />
        </div>

        {/* Live Instruction Trace Gutter */}
        <div className="flex flex-col bg-[#0A0D12]">
          <div className="px-3 py-1.5 bg-[#0D1015] border-b border-slate-800/60 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Instruction Trace</span>
            <span className="font-mono tabular-nums">PC = {snapshot.pc}</span>
          </div>
          <div className="h-80 overflow-y-auto font-mono text-xs leading-6 p-2 space-y-0.5">
            {lines.map((lineText, idx) => {
              const lineNum = idx + 1;
              const isNext = nextLineNumber === lineNum;
              const isLast = snapshot.lastExecutedLine === lineNum;
              const lineErr = errorByLine.get(lineNum);

              return (
                <div
                  key={lineNum}
                  className={`flex items-start gap-2 px-2 rounded ${
                    lineErr
                      ? 'bg-red-950/50 text-red-200'
                      : isNext
                      ? 'bg-cyan-950/60 text-cyan-100'
                      : isLast
                      ? 'bg-slate-800/60 text-slate-200'
                      : 'text-slate-400'
                  }`}
                >
                  <span className="w-6 shrink-0 text-right text-slate-600 select-none tabular-nums">
                    {lineNum}
                  </span>
                  <span className="w-3 shrink-0 select-none text-cyan-400">
                    {isNext ? '▶' : ''}
                  </span>
                  <span className="whitespace-pre overflow-x-auto">{lineText || ' '}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Parse / Runtime Error Banner */}
      {(!parseResult.ok || snapshot.errorMessage) && (
        <div className="px-4 py-2.5 bg-red-950/40 border-t border-red-900/60 text-xs text-red-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {parseResult.errors.map((err, i) => (
              <div key={i} className="font-mono">
                Line {err.lineNumber}: {err.message}
              </div>
            ))}
            {snapshot.errorMessage && parseResult.ok && (
              <div className="font-mono">{snapshot.errorMessage}</div>
            )}
          </div>
        </div>
      )}

      {/* LocalStorage Save Bar */}
      <div className="px-4 py-2.5 bg-[#0D1015] border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Program name..."
            className="bg-[#090B0E] border border-slate-700/80 rounded-md px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors"
          >
            {justSaved ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Save className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>{justSaved ? 'Saved' : 'Save Sketch'}</span>
          </button>
        </div>

        {savedPrograms.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Saved:</span>
            {savedPrograms.slice(0, 4).map((prog) => (
              <div
                key={prog.id}
                className="inline-flex items-center gap-1 bg-[#151A22] border border-slate-800 rounded px-2 py-1"
              >
                <button
                  onClick={() => loadCustomProgram(prog)}
                  className="text-slate-200 hover:text-cyan-300 transition-colors"
                >
                  {prog.title}
                </button>
                <button
                  onClick={() => deleteCustomProgram(prog.id)}
                  className="text-slate-500 hover:text-red-400 ml-1"
                  aria-label={`Delete ${prog.title}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
