import React, { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

const label = (q) => {
  const text = q.description || "";
  return text.substring(0, 18) + (text.length > 18 ? "…" : "");
};

const fill = (selected, darkMode) => (selected ? "#ff6347" : darkMode ? "#88d1c0" : "#2f8f7a");

// The dependency graph. It is rebuilt whenever the quests change; node positions and the view are remembered between rebuilds.
// Nodes can be reached with the keyboard (Tab, then Enter or Space), the view can be dragged and zoomed.
export default function QuestGraph({ quests, selectedId, darkMode, onSelect }) {
  const svgRef = useRef();
  const positions = useRef(new Map());
  const view = useRef(d3.zoomIdentity);
  const zoomBehaviour = useRef(null);
  const select = useRef(onSelect);
  const [resized, setResized] = useState(0);
  select.current = onSelect; // d3 handlers outlive a render and must always call the latest one

  useEffect(() => {
    const handleResize = () => setResized((n) => n + 1);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    if (quests.length === 0) return undefined;

    const width = svgRef.current.parentElement.clientWidth || 300;
    const height = 500;
    svg.attr("width", width).attr("height", height);

    const root = svg.append("g").attr("class", "view");
    const zoom = d3
      .zoom()
      .scaleExtent([0.3, 4])
      .extent([[0, 0], [width, height]])
      .on("zoom", (event) => {
        view.current = event.transform;
        root.attr("transform", event.transform);
      });
    zoomBehaviour.current = zoom;
    svg.call(zoom).on("dblclick.zoom", null);
    svg.call(zoom.transform, view.current);

    const nodes = quests.map((q) => ({ id: q.id, label: label(q), full: q.description || "", ...positions.current.get(q.id) }));
    const known = new Set(nodes.map((n) => n.id));
    // a file may name prerequisites that do not exist; d3 cannot link to those
    const links = quests.flatMap((q) =>
      (q.prerequisites || []).filter((p) => known.has(p)).map((p) => ({ source: p, target: q.id })),
    );

    const line = darkMode ? "#aaa" : "#666";
    const text = darkMode ? "#e2e8f0" : "#1a202c";
    root
      .append("defs")
      .append("marker")
      .attr("id", "arrow")
      .attr("viewBox", "0 -5 10 10")
      .attr("refX", 19)
      .attr("refY", 0)
      .attr("markerWidth", 6)
      .attr("markerHeight", 6)
      .attr("orient", "auto")
      .append("path")
      .attr("d", "M0,-5L10,0L0,5")
      .attr("fill", line);

    const link = root
      .append("g")
      .selectAll("line")
      .data(links)
      .enter()
      .append("line")
      .attr("stroke", line)
      .attr("stroke-opacity", 0.7)
      .attr("stroke-width", 2)
      .attr("marker-end", "url(#arrow)");

    const simulation = d3
      .forceSimulation(nodes)
      .force("link", d3.forceLink(links).id((d) => d.id).distance(110))
      .force("charge", d3.forceManyBody().strength(-500))
      .force("collide", d3.forceCollide(46))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("x", d3.forceX(width / 2).strength(0.08))
      .force("y", d3.forceY(height / 2).strength(0.08));

    const open = (d) => select.current(d.id);
    const node = root
      .append("g")
      .attr("class", "nodes-group")
      .selectAll("g")
      .data(nodes)
      .enter()
      .append("g")
      .attr("class", "node")
      .attr("data-id", (d) => d.id)
      .attr("tabindex", 0)
      .attr("role", "button")
      .attr("aria-label", (d) => `Quest ${d.id}: ${d.full || "no description"}`)
      .style("cursor", "pointer")
      .call(
        d3
          .drag()
          .on("start", (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on("drag", (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on("end", (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          }),
      )
      .on("click", (event, d) => {
        event.stopPropagation();
        open(d);
      })
      .on("keydown", (event, d) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open(d);
        }
      });

    node.append("title").text((d) => `Quest ${d.id}: ${d.full}`);
    node.append("circle").attr("r", 13).attr("class", "node-circle").attr("fill", fill(false, darkMode));
    node.append("text").attr("dy", -19).attr("text-anchor", "middle").attr("font-size", "12px").attr("font-weight", "bold").attr("fill", text).text((d) => `#${d.id}`);
    node.append("text").attr("dy", 31).attr("text-anchor", "middle").attr("font-size", "12px").attr("fill", text).text((d) => d.label);

    simulation.on("tick", () => {
      link
        .attr("x1", (d) => d.source.x)
        .attr("y1", (d) => d.source.y)
        .attr("x2", (d) => d.target.x)
        .attr("y2", (d) => d.target.y);
      // keep the nodes, and their labels, inside the picture
      nodes.forEach((d) => {
        d.x = Math.max(70, Math.min(width - 70, d.x));
        d.y = Math.max(40, Math.min(height - 40, d.y));
      });
      node.attr("transform", (d) => `translate(${d.x},${d.y})`);
      nodes.forEach((d) => positions.current.set(d.id, { x: d.x, y: d.y }));
    });

    return () => simulation.stop();
  }, [quests, darkMode, resized]);

  useEffect(() => {
    d3.select(svgRef.current)
      .selectAll(".node")
      .select("circle")
      .attr("fill", (d) => fill(d.id === selectedId, darkMode));
  }, [quests, selectedId, darkMode, resized]);

  const resetView = () => {
    view.current = d3.zoomIdentity;
    if (zoomBehaviour.current && svgRef.current) d3.select(svgRef.current).call(zoomBehaviour.current.transform, d3.zoomIdentity);
  };

  return (
    <div className="relative">
      <svg ref={svgRef} className="w-full h-full" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Quest dependency graph" />
      {quests.length > 0 && (
        <button
          onClick={resetView}
          className={`absolute top-1 right-1 px-2 py-1 text-xs rounded ${darkMode ? "bg-gray-700 text-white hover:bg-gray-600" : "bg-gray-200 text-gray-900 hover:bg-gray-300"}`}
        >
          Reset view
        </button>
      )}
    </div>
  );
}
