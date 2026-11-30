"use client";
import { useEffect, useState } from "react";
import { useEveAgent } from "eve/react";
import { openInteractions } from "eve/events";
import { MappingProposal, type Mapping } from "@/lib/schema";

/**
 * Live Step 2: drives the eve agent. The agent profiles columns, proposes mappings and calls
 * apply_mapping; eve pauses that call for a person when code finds unapproved flagged mappings.
 */
export default function AgentPanel({ data, onMappings, onError }: { data?: string; onMappings: (m: Mapping[]) => void; onError: (msg: string) => void }) {
  const agent = useEveAgent();
  const [reply, setReply] = useState("");
  const started = agent.messages.length > 0;
  const parts = agent.messages.flatMap((m) => (m.role === "assistant" ? m.parts : []));
  const tools = parts.filter((p) => p.type === "tool");
  const texts = parts.filter((p) => p.type === "text");
  const pending = openInteractions(agent.view).filter((i) => i.request.kind === "approval" && i.answer === undefined);

  // Surface the agent's proposed mappings in the mapping table as soon as apply_mapping has input.
  const applyInput = [...tools].reverse().find((p) => p.type === "tool" && p.name === "apply_mapping" && p.input)?.input;
  useEffect(() => {
    const parsed = MappingProposal.safeParse(applyInput);
    if (parsed.success) onMappings(parsed.data.mappings);
  }, [applyInput, onMappings]);

  useEffect(() => { if (agent.error) onError(agent.error.message); }, [agent.error, onError]);

  return (
    <div className="agent">
      <div className="row">
        <b className="agentName"><span className="pulse" />eve agent</b>
        <button disabled={agent.status !== "idle"} onClick={() => { agent.newSession(); void agent.send(data
          ? `Map the customer's uploaded export onto the target schema, then apply it.\n<customer_data>\n${data.slice(0, 60_000)}\n</customer_data>`
          : "Map the customer's sample export onto the target schema, then apply it."); }}>
          {started ? "Run agent again" : "Run agent"}
        </button>
        <span className="muted small">status: {agent.status}</span>
      </div>
      <ol className="small">
        {tools.map((p) => p.type === "tool" && (
          <li key={p.callId}><code>{p.name}</code> — <b className={p.state === "approval" ? "flagtxt" : ""}>{p.state}</b></li>
        ))}
      </ol>
      {pending.map(({ interactionId, request }) => (
        <div className="approval" key={interactionId}>
          <b className="approvalTitle">⏸ Agent paused for your approval</b>
          <p>{request.prompt}</p>
          <div className="row">
            {request.options?.map((o) => (
              <button key={o.id} className={/approve|allow|yes/i.test(o.label) ? "primary" : ""} onClick={() => void agent.respond([{ interactionId, optionId: o.id }])}>{o.label}</button>
            ))}
          </div>
        </div>
      ))}
      {texts.length > 0 && <div className="small agenttext">{texts.map((p, i) => p.type === "text" && <p key={p.id ?? i}>{p.text}</p>)}</div>}
      {started && pending.length === 0 && (
        <div className="row agentReply">
          <input className="input" style={{ flex: 1, margin: 0 }} placeholder="Reply to the agent (e.g. answer its question, give an FX rate)" value={reply} onChange={(e) => setReply(e.target.value)} disabled={agent.status !== "idle"} />
          <button className="small" disabled={agent.status !== "idle" || !reply.trim()} onClick={() => { void agent.send(reply.trim()); setReply(""); }}>Send reply</button>
        </div>
      )}
    </div>
  );
}
