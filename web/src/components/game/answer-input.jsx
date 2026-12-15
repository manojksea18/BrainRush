"use client";

import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UNIT_LABEL } from "@/lib/game";
import { cn } from "@/lib/utils";

const optionClass = "w-full rounded-xl border border-border bg-card px-4 py-4 text-left font-medium transition-all hover:border-primary hover:bg-primary/10 disabled:pointer-events-none";

function Choice({ question, disabled, onAnswer }) {
  const versus = question.type === "HIGHER_LOWER";
  return (
    <div className={cn("grid gap-3", versus ? "sm:grid-cols-[1fr_auto_1fr] sm:items-center" : "sm:grid-cols-2")}>
      {question.options.map((o, i) => (
        <Fragment key={o.id}>
          {versus && i === 1 && <span className="text-center text-sm font-bold text-muted-foreground">VS</span>}
          <button type="button" disabled={disabled} onClick={() => onAnswer(o.id)} className={cn(optionClass, versus && "py-8 text-center text-lg")}>
            {!versus && <span className="mr-3 text-muted-foreground uppercase">{o.id}</span>}
            {o.label}
          </button>
        </Fragment>
      ))}
    </div>
  );
}

function TrueFalse({ disabled, onAnswer }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <button type="button" disabled={disabled} onClick={() => onAnswer(true)} className={cn(optionClass, "py-6 text-center text-lg hover:border-emerald-400 hover:bg-emerald-500/10")}>True</button>
      <button type="button" disabled={disabled} onClick={() => onAnswer(false)} className={cn(optionClass, "py-6 text-center text-lg hover:border-rose-400 hover:bg-rose-500/10")}>False</button>
    </div>
  );
}

// Tap items in order; tap a placed item to take it back.
function Ranking({ question, disabled, onAnswer }) {
  const [order, setOrder] = useState([]);
  const toggle = (id) => setOrder((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">Tap the items in order, first to last.</p>
      <div className="grid gap-2">
        {question.options.map((o) => {
          const pos = order.indexOf(o.id);
          return (
            <button key={o.id} type="button" disabled={disabled} onClick={() => toggle(o.id)} aria-pressed={pos >= 0}
              className={cn(optionClass, "flex items-center gap-3 py-3", pos >= 0 && "border-primary bg-primary/10")}>
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-full border text-sm", pos >= 0 ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground")}>
                {pos >= 0 ? pos + 1 : ""}
              </span>
              {o.label}
            </button>
          );
        })}
      </div>
      <Button size="lg" disabled={disabled || order.length !== question.options.length} onClick={() => onAnswer(order)}>Lock in order</Button>
    </div>
  );
}

function Estimate({ question, disabled, onAnswer }) {
  const [value, setValue] = useState("");
  const n = Number(value.replace(/,/g, ""));
  const valid = value !== "" && Number.isFinite(n) && n > 0;
  return (
    <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (valid) onAnswer(n); }}>
      <label className="sr-only" htmlFor="estimate">Your estimate</label>
      <div className="relative flex-1">
        <Input id="estimate" inputMode="decimal" autoFocus autoComplete="off" value={value} disabled={disabled}
          onChange={(e) => setValue(e.target.value)} placeholder="Your best guess" className="h-12 pr-20 text-lg" />
        <span className="absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{UNIT_LABEL[question.unit] ?? question.unit}</span>
      </div>
      <Button type="submit" size="lg" className="h-12 px-6" disabled={disabled || !valid}>Submit</Button>
    </form>
  );
}

export function AnswerInput(props) {
  switch (props.question.type) {
    case "TRUE_FALSE": return <TrueFalse {...props} />;
    case "RANKING": return <Ranking key={props.question.id} {...props} />;
    case "ESTIMATION": return <Estimate key={props.question.id} {...props} />;
    default: return <Choice {...props} />;
  }
}
