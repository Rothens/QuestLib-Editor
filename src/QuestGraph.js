import React, { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

const label = (q) => {
  const text = q.description || "";
  return text.substring(0, 20) + (text.length > 20 ? "..." : "");
};

const fill = (selected, darkMode) => (selected ? "#ff6347" : darkMode ? "#88d1c0" : "#69b3a2");

// The dependency graph. It is rebuilt whenever the quests change; node positions are remembered between rebuilds.
export default function QuestGraph({ quests, selectedId, darkMode, onSelect }) {
  const svgRef = useRef();
  const positions = useRef(new Map());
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

    const nodes = quests.map((q) => ({ id: q.id, label: label(q), ...positions.current.get(q.id) }));
    const known = new Set(nodes.map((n) => n.id));
    // a file may name prerequisites that do not exist; d3 cannot link to those
    const links = quests.flatMap((q) =>
      (q.prerequisites || []).filter((p) => known.has(p)).map((p) => ({ source: p, target: q.id })),
    );

    const line = darkMode ? "#aaa" : "#999";
    const text = darkMode ? "#e2e8f0" : "#1a202c";
    svg
      .append("defs")
      .append("marker")
      .attr("id", "arrow")
      .attr("viewBox", "0 -5 10 10")
      .attr("refX", 15)
      .attr("refY", 0)
      .attr("markerWidth", 6)
      .attr("markerHeight", 6)
      .attr("orient", "auto")
      .append("path")
      .attr("d", "M0,-5L10,0L0,5")
      .attr("fill", line);

    const link = svg
      .append("g")
      .selectAll("line")
      .data(links)
      .enter()
      .append("line")
      .attr("stroke", line)
      .attr("stroke-opacity", 0.6)
      .attr("stroke-width", 2)
      .attr("marker-end", "url(#arrow)");

    const simulation = d3
      .forceSimulation(nodes)
      .force("link", d3.forceLink(links).id((d) => d.id).distance(100))
      .force("charge", d3.forceManyBody().strength(-300))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("x", d3.forceX(width / 2).strength(0.1))
      .force("y", d3.forceY(height / 2).strength(0.1));

    const node = svg
      .append("g")
      .attr("class", "nodes-group")
      .selectAll("g")
      .data(nodes)
      .enter()
      .append("g")
      .attr("class", "node")
      .attr("data-id", (d) => d.id)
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
        select.current(d.id);
      });

    node.append("circle").attr("r", 10).attr("class", "node-circle").attr("fill", fill(false, darkMode));
    node.append("text").attr("dy", -15).attr("text-anchor", "middle").attr("font-size", "10px").attr("fill", text).text((d) => `ID: ${d.id}`);
    node.append("text").attr("dy", 25).attr("text-anchor", "middle").attr("font-size", "10px").attr("fill", text).text((d) => d.label);

    simulation.on("tick", () => {
      link
        .attr("x1", (d) => d.source.x)
        .attr("y1", (d) => d.source.y)
        .attr("x2", (d) => d.target.x)
        .attr("y2", (d) => d.target.y);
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

  return <svg ref={svgRef} className="w-full h-full" preserveAspectRatio="xMidYMid meet" />;
}
