export const archiveCategory = "项目档案";
export const archiveProjects = Object.freeze({
  "satellite-agent": "Harness 平台与卫星物联网故障诊断",
  "receiver-decision": "地面站接收机智能运维决策模型",
  "rag-system": "RAG 检索增强系统",
  "local-vllm": "本地模型部署与 vLLM 推理优化",
});

export const archiveAliases = Object.freeze({
  "archive-satellite-router": "archive-satellite-agent",
  "archive-satellite-operations": "archive-satellite-agent",
  "archive-satellite-context": "archive-satellite-agent",
  "archive-receiver-evaluation": "archive-receiver-decision",
  "archive-rag-retrieval": "archive-rag-system",
  "archive-rag-parsing": "archive-rag-system",
  "archive-rag-publication": "archive-rag-system",
  "archive-rag-mcp": "archive-rag-system",
  "archive-local-vllm-measurement": "archive-local-vllm",
});

export const archiveDocumentId = (id) => Object.hasOwn(archiveAliases, id) ? archiveAliases[id] : id;
