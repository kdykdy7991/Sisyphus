{"id":"q-refold-fingerprint-check","title":"ReFold 为什么需要消息指纹校验？具体如何实现，有什么性能开销？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-23","updatedAt":"2026-12-23T08:39:42.000Z","summary":"Step 使用原始消息数组的绝对下标，Pi SDK 紧急 Compaction 可能改写数组导致旧索引失效；FoldingState 对每条已观察消息保存 SHA256 指纹，恢复前校验序列完整性，不一致则进入降级状态，完整恢复存在 O(B) 校验开销。","tags":["Agent Harness","ReFold","Compaction","消息指纹","SHA256","降级机制"],"related":["q-history-recall-refold-handoff","q-business-event-vs-pi-message","q-context","q-pi-session-tree-recovery-compaction","record-company-a-1"],"stage":"个人项目","status":"initial","source":"用户提供的某公司 A 一面整理问答第 7 题（引申）","factStatus":"Compaction 前后对比、SHA256 指纹、降级机制与 O(B) 开销来自用户口述；消息版本号、变更事件与不可变消息为尚未实现的后续方向","parent":"q-history-recall-refold-handoff"}

## 参考回答

Step 使用的是原始消息数组的绝对下标。正常情况下，消息不断向数组尾部追加，已有索引保持有效。但 Pi SDK 的紧急 Compaction 机制可能修改原始消息数组，导致旧索引指向错误的消息。

![紧急 Compaction 前后消息数组对比、旧 Step 索引失效与指纹校验降级](/media/q-refold-fingerprint-compaction.svg)

例如 Compaction 前下标 2、3 是「查询网络」「网络正常」，旧 Step 索引 `start=2、end=4` 读取的正是这两条；Compaction 后数组头部被压缩摘要替换、下标整体左移，同一个旧索引仍能读取消息，但读到的内容已经发生变化。

为避免这种情况，`FoldingState` 会对每条已观察过的原始消息计算并保存指纹：

```
SHA256(JSON.stringify(message))
```

这里的 `message` 是单条完整消息对象，包括角色、正文、工具调用参数、工具结果等可序列化字段。`FoldingState` 内部维护：

```ts
steps: Step[]           // Step 的位置索引和状态
fingerprints: string[]  // 原始消息的指纹
```

虽然 ReFold 主要折叠工具调用历史，但指纹校验覆盖所有已观察过的消息，因为普通消息发生删除或修改，也可能影响后续 Step 的位置。

恢复时先校验消息序列的完整性。如果发现指纹不一致，就进入降级状态，避免使用失效索引恢复错误内容。当前实现不会自动搜索消息的新位置或修复旧索引。

因此，虽然 Step 定位是 $O(1)$，但当前完整恢复过程仍然存在 $O(B)$ 的指纹校验开销，其中 $B$ 为已观察消息的总序列化大小。后续可以考虑通过消息版本号、变更事件或不可变消息机制减少重复校验，目前尚未实现。
