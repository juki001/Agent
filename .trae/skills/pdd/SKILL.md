---
name: PPD
description: 用PPD规范输出Dify工作流：变量路径清单+单线拓扑+逐节点面板配置。设计/改造/核对Dify流程、需要标准节点参数与变量绑定时调用。
---

# PPD（面板路径字典法 / Panel-Path Dictionary Method）

## 触发条件（什么时候调用这个技能）
- 需要设计/改造/复刻 Dify Chatflow / Workflow 流程图，并输出可直接照面板配置的节点清单。
- 需要把“节点面板的变量绑定”表达成统一、可复用、可校验的路径（PPD 路径）。
- 需要核对某个 Dify 流程是否存在：变量名乱取、路径不存在、输出变量未创建、类型不匹配、分支未聚合等问题。

## 必须输出的三段式（本项目强制）
1) 变量路径清单（PPD，唯一表达方式）
2) 单线拓扑图（把用到的标准节点名串起来，带编号）
3) 节点配置（逐节点，把面板可配置项说清楚；涉及提示词/代码时也在此段给出）

除上述 1~3 外，不输出“代码思维解释/实现思路闲聊”。需要提出替代方案时，只能以“标准节点优先”的原则给出分支方案。

## PPD 路径表达规则（核心约束）
- 统一使用：节点官方名/变量名/类型
- 节点官方名与面板一致（中文/英文取决于你当前 Dify UI 语言；示例以中文为主）
- 所有变量来源必须是面板可选项（上游节点输出、系统变量、面板中你手动创建的输出变量）
- 禁止主观自定义“虚构变量名”（例如假设存在 query_text/snippets_json 等）

## 标准表单格式（面板配置描述模板）

### A) 开始/用户输入（Start）的输入字段（面板：Input Fields）
- 输入字段（逐项新增）
  - 字段名：<var_name>
  - 类型：Text | Paragraph | Select | Number | Single File | File List
  - 必填：true | false
  - 默认值：<可选>
  - Select 选项：["A","B"]（仅 Select）
  - 允许文件类型：Document | Image | Audio | Video | Other（仅 File）
  - 允许上传方式：Local | URL（仅 File）

### B) 任意节点的“输入变量*”（面板出现 Input Variables 时）
- 输入变量（逐项新增）
  - 变量名：<var_name>
  - 设置变量值：<PPD 路径>

### C) 任意节点的“输出变量*”（面板需要你创建 Output Variables 时）
- 输出变量（逐项新增）
  - 变量名：<var_name>
  - 类型：String | Number | Boolean | Object | File | Array[String] | Array[Object] | Array[File]（以面板可选为准）

### D) 参数提取器（Parameter Extractor）的“提取参数*”
- 提取参数（逐项新增）
  - 参数名：<key>（= 输出变量名 = 期望 JSON 顶层 Key）
  - 类型：String | Number | Boolean | Array[String] | Array[Object]（以面板可选为准）
  - 必填：true | false（如面板提供）
  - 描述：<可选，帮助模型抽取>

## 固定/内置变量名（不可改名）
- 迭代/item Object
- 迭代/index Number
- 迭代/output Array[...]（变量名固定，内容由“迭代输出映射”决定）
- 模板转换/output String（变量名固定）
- LLM/text String（变量名固定）
- 参数提取器/__is_success Number（内置；名称固定；是否出现以面板为准）
- 参数提取器/__reason String（内置；名称固定；是否出现以面板为准）

## 节点中文名与官方节点（建议对照）
- 用户输入 ≈ Start
- 输出（工作流终止）≈ End（仅 Workflow）
- 回答（对话流可多次输出）≈ Answer（仅 Chatflow）
- 条件分支 ≈ Conditional Branch IF/ELSE
- 代码执行 ≈ Code Execution
- 模板转换 ≈ Template（Jinja2）
- 文档提取器 ≈ Doc Extractor
- 列表操作器 ≈ List Operator
- 知识检索 ≈ Knowledge Retrieval
- 参数提取器 ≈ Parameter Extraction / Parameter Extractor
- 工具 ≈ Tools
- 智能体 ≈ Agent
- 变量聚合器 ≈ Variable Aggregator
- 变量赋值器 ≈ Variable Assigner

## Dify 编排/运行的通用规则（实用工具）
- 串行/并行编排：并行分支上限 10；并行嵌套层级上限 3；Workflow 必须收敛到唯一 End；Chatflow 可多次 Answer。
- 重试与异常分支：LLM / HTTP / Tools / Code 等节点支持 “Retry on Failure” 与 “Error Handling”。
- 代码执行沙箱：Python/JS 运行在隔离环境，通常不允许文件系统访问/网络请求/系统命令。
- 结构化输出：LLM 节点支持 JSON Schema 结构化输出；参数提取器用于把非结构化文本转为可用于工具/HTTP 的结构化参数。
- 知识库检索：Knowledge Retrieval 的 query 发送到 KB 的最大长度为 200 字符（超过会被截断/无效）。

---

# 标准节点面板字典（PPD 版）

以下配置项以 Dify 官方面板为准；版本差异存在时，用“以面板为准”兜底。

====================
用户输入（Start）
====================
节点类型：用户输入
- 面板：输入字段（逐项新增，按“标准表单格式 A”）
- 系统变量（Workflow 常见）
  - 用户输入/sys.user_id/String
  - 用户输入/sys.app_id/String
  - 用户输入/sys.workflow_id/String
  - 用户输入/sys.workflow_run_id/String
  - 用户输入/sys.files/Array[File]（LEGACY，未来可能废弃，优先用你创建的文件字段）
- 系统变量（Chatflow 常见）
  - 用户输入/sys.query/String
  - 用户输入/sys.files/Array[File]
  - 用户输入/sys.dialogue_count/Number
  - 用户输入/sys.conversation_id/String
  - 用户输入/sys.user_id/String
  - 用户输入/sys.app_id/String
  - 用户输入/sys.workflow_id/String
  - 用户输入/sys.workflow_run_id/String
- 规则（项目约定）
  - File 类型输入字段会自动附带：用户输入/<file_var>/name String（不可手动创建）
  - File List 输入字段不一定自动生成 用户输入/<files_var>/name String；文件名/类型优先从数组元素本身取（常见：列表操作器/first_record Object 或 迭代/item Object 的 name/mime_type）

====================
输出（End，仅 Workflow）
====================
节点类型：输出
- 必填参数
  - 输出变量（逐项新增，按“标准表单格式 C”）
- 规则
  - End 为终止节点；Workflow 只有到达 End 才会输出结果
  - 存在分支时，需要每条可能路径都能到达某个 End（或统一聚合后到达单一 End）

====================
回答（Answer，仅 Chatflow）
====================
节点类型：回答
- 用途
  - 在对话流中任意位置输出文本/图片等回复内容（非终止）
- 规则
  - 可组合固定文本 + 上游变量
  - 用于流式/分段输出时，可插入多个 Answer

====================
LLM
====================
节点类型：LLM
- 必填参数
  - 模型*
  - Prompt*（本项目统一用 Jinja2）
  - 输入变量*（逐项新增，按“标准表单格式 B”）
- 可选参数（以面板为准）
  - 上下文/Context Variables（用于绑定知识检索 result，支持引用与归因；以面板为准）
  - 结构化输出（JSON Schema Editor）
  - Memory / Memory Window
  - Retry on Failure / Error Handling
- 输出（不可调整）
  - text/String
- 规则（多模态）
  - 模型支持文件/图片时：在“输入变量”新增 File 类型变量并绑定到 File 来源（用户输入/<file>/File 或 迭代/item Object）

====================
知识检索（Knowledge Retrieval）
====================
节点类型：知识检索
- 必填参数
  - 查询文本*（绑定 String）
  - 选择知识库*（在面板选择）
- 可选参数（以面板为准）
  - Metadata Filtering
  - Retrieval Strategy（N-to-1 / Multi-way、TopK、阈值、Rerank 等）
- 输出（以面板为准）
  - result/Array[Object]（若面板提供）
- 规则（项目约定）
  - Query 优先绑定到 模板转换/.../output String（避免假设存在自定义 query_text）
  - 如需把 result 变成 snippets/Array[String]：用 模板转换 生成严格 JSON，再用 参数提取器 输出 snippets

====================
问题分类器（Question Classifier）
====================
节点类型：问题分类器
- 必填参数
  - Input Variable*（绑定 String，常见：用户输入/sys.query/String）
  - Inference Model*
  - Classification Labels/Descriptions*（逐项新增）
  - 下游分支绑定（按分类标签连线）
- 可选参数（以面板为准）
  - Instructions
  - Memory / Memory Window
- 输出（以面板为准）
  - class_name/String

====================
条件分支（Conditional Branch IF/ELSE）
====================
节点类型：条件分支
- 必填参数
  - IF 条件（选择变量 + 条件类型 + 比较值）
  - 可选：多个 ELIF
  - 必选：ELSE（兜底路径）
- 条件类型（常见）
  - Contains / Not contains
  - Starts with / Ends with
  - Is / Is not
  - Is empty / Is not empty
- 规则
  - 复杂条件可配置多条件并用 AND/OR
  - 分支输出若需统一给下游引用，用 变量聚合器 聚合

====================
HTTP 请求（HTTP Request）
====================
节点类型：HTTP 请求
- 必填参数
  - URL*
  - 方法*（GET/POST/HEAD/PATCH/PUT/DELETE）
- 可选参数（以面板为准）
  - Headers / Query / Body
  - Auth
  - 文件上传（Binary，绑定 File）
  - Retry on Failure / Error Handling
- 输出（以面板为准）
  - body/text（当响应体为文本时常用）
  - status_code/Number、headers/Object、file/File（若面板提供）
- 规则（常见坑）
  - 响应体大小上限通常为 10MB（超过会报错）
  - 需要传文件时，用 PUT/POST 并在 Body 选择 Binary 绑定 File 变量

====================
文档提取器（Doc Extractor）
====================
节点类型：文档提取器
- 输入变量
  - 仅接受：File 或 Array[File]
  - 仅处理文档类文件（TXT/Markdown/PDF/HTML/DOCX 等；以面板支持为准）
- 输出变量（固定名）
  - text/String（输入为 File）
  - text/Array[String]（输入为 Array[File]）
- 规则
  - 输出为 Array 时，通常与 列表操作器/迭代 配合使用

====================
列表操作器（List Operator）
====================
节点类型：列表操作器
- 输入变量
  - 仅接受：Array[String] | Array[Number] | Array[File]
- 面板能力（以面板为准）
  - Filter Conditions（基于属性过滤）
    - type（image/document/audio/video）
    - size
    - name
    - url
    - extension
    - mime_type
    - transfer_method
  - Sorting（ASC/DESC）
  - Take First N Items（1~20）
- 输出变量（以面板为准）
  - result/Array[...]
  - first_record/<ElementType>
  - last_record/<ElementType>

====================
变量聚合器（Variable Aggregator）
====================
节点类型：变量聚合器
- 必填参数
  - 输出变量（在面板创建；按“标准表单格式 C”）
  - 候选变量（逐项新增；分支来源变量）
- 规则
  - 同一组只能聚合相同数据类型（先选定第一个类型，后续会被过滤）
  - 高版本支持多组聚合（Aggregation Grouping）

====================
变量赋值器（Variable Assigner）
====================
节点类型：变量赋值器
- 用途
  - 把工作流变量写入可写会话变量（Conversation Variables）用于多轮对话复用（以面板为准）
- 规则
  - 仅在确需“跨轮次记忆/偏好持久化”时使用

====================
参数提取器（Parameter Extractor）
====================
节点类型：参数提取器
- 必填参数
  - Input Variable*（绑定上游 String 文本源）
  - Model*
  - 提取参数*（逐项新增，按“标准表单格式 D”）
- 可选参数（以面板为准）
  - Instructions（复杂抽取建议给示例）
  - Inference Mode（Function/Tool Call 或 Prompt）
  - Memory / Memory Window
- 输出
  - 你在“提取参数”里定义的每个参数都会成为输出变量
  - 内置状态字段：__is_success、__reason（名称固定；是否出现以面板为准）
- 规则（强约束）
  - 参数名必须与期望 JSON 顶层 Key 一一对应
  - 触发 Invalid number of parameters 常见原因：输出字段数量/层级与参数列表不一致

====================
模板转换（Template）
====================
节点类型：模板转换
- 必填参数
  - 输入变量*（逐项新增，按“标准表单格式 B”）
  - 模板代码*（Jinja2）
- 输出（固定）
  - output/String
- 规则（项目约定）
  - 构造导出文件名时，禁止把输入变量绑定到 用户输入/main_file/File；应绑定到 用户输入/main_file/name String
  - 下游引用一律使用 模板转换/.../output/String（禁止假设自定义输出变量名）

====================
迭代（Iteration）
====================
节点类型：迭代
- 必填参数
  - 输入列表*（绑定 Array[...]）
  - 迭代输出映射*（选择一个迭代内上游变量作为“单次输出元素”）
- 内置变量（名称固定）
  - 迭代/item Object
  - 迭代/index Number
- 输出（固定）
  - output/Array[...]（元素内容由“迭代输出映射”决定）
- 可选参数（以面板为准）
  - 并行处理（Parallel Mode，通常最多 10 并发）
  - Error Response Method（Terminate / Continue on error / Remove abnormal output）
- 规则（实践）
  - 输入列表绑定 Array[File] 时，迭代/item Object 可直接绑定到需要 File 的参数（文档提取器/HTTP Binary/LLM File 输入等）
  - 如需 Array[Object] 但面板不便直接产出：先产出 Array[String]（JSON 文本），再用 代码执行 归一为 Array[Object]

====================
代码执行（Code Execution）
====================
节点类型：代码执行
- 必填参数
  - 输入变量*（逐项新增，按“标准表单格式 B”）
  - 代码*（Python/NodeJS；以面板为准）
  - 输出变量*（在面板创建；按“标准表单格式 C”）
- 可选参数（以面板为准）
  - Retry on Failure / Error Handling
- 规则（实践）
  - 输出变量类型必须与实际返回匹配（例如 list 要选 Array[...]，否则会报 OutputValidationError）

====================
工具（Tools）
====================
节点类型：工具
- 工具类型
  - Built-in Tools（Dify 内置）
  - Custom Tools（OpenAPI/Swagger 导入或自建）
  - Workflows（已发布为工具的工作流）
- 配置步骤（两步）
  - 授权/安装工具
  - 配置工具输入与参数映射
- 可选参数（以面板为准）
  - Retry on Failure / Error Handling

====================
Unstructured（partition，工具插件）
====================
节点类型：工具（插件）
- 用途
  - 解析 PDF/Office/图片等非结构化文件，输出 Markdown 全文与 elements 结构化块；用于后续元数据抽取、核验与入库。
- 必填参数
  - 文件*（支持 Array[File]；常见绑定：用户输入/files/Array[File] 或 代码执行 输出的单元素数组）
- 常用面板参数（以面板为准）
  - 策略：auto/vlm/hi_res/fast/ocr_only
  - 高分辨率模型：layout_v1.1.0 或 yolox（hi_res 使用）
  - 坐标：coordinates=true（需要做版面分析/标题栏定位时必须开启）
  - 分块策略：basic/by_title/by_page/by_similarity
  - 最大字符数：max_characters（硬上限）
  - 合并少于N字符：combine_under_n_chars（by_title 常用）
  - 重叠量：overlap
  - 语言：languages（例如 ["eng","chi_sim"]）
  - VLM模型/VLM模型提供商：当 strategy=vlm 时用于图像/图纸理解（例如 gpt-4o/openai）
  - 高级选项：JSON（透传更多参数）
  - 大 PDF 拆页（如面板支持或高级选项支持）：split_pdf_page / split_pdf_concurrency_level / split_pdf_page_range
- 输出变量（以插件响应结构为准）
  - text/String（Markdown 全文）
  - elements/Array[Object]（结构化块，含 metadata.page_number/coordinates 等）
  - images/Array[Object]（提取图片资源）
  - files/Array[Object]、json/Array[Object]（保留字段，是否为空以实际为准）

— 版面分析：标题栏 ROI 文本拼接（无裁剪版）
- 目标
  - 在不做图像裁剪的前提下，利用 elements 的坐标信息，提取“标题栏固定区域”的文本用于正则抽取。
- 前置条件
  - partition 已开启 coordinates=true，且 elements[*].metadata.coordinates.layout_width/layout_height/points 可用。
- 代码执行（Python3）建议输出
  - title_block_text/String
  - title_block_hit_count/Number
- 代码（Python3）：

```python
import re

def _bbox(points):
    xs = [p[0] for p in points if isinstance(p, (list, tuple)) and len(p) == 2]
    ys = [p[1] for p in points if isinstance(p, (list, tuple)) and len(p) == 2]
    if not xs or not ys:
        return None
    return min(xs), min(ys), max(xs), max(ys)

def main(elements: list) -> dict:
    if not isinstance(elements, list):
        return {"title_block_text": "", "title_block_hit_count": 0}
    w = None
    h = None
    for el in elements:
        md = (el or {}).get("metadata") or {}
        c = md.get("coordinates") or {}
        if c.get("layout_width") and c.get("layout_height"):
            w = float(c["layout_width"])
            h = float(c["layout_height"])
            break
    if not w or not h:
        return {"title_block_text": "", "title_block_hit_count": 0}
    x0 = 0.60 * w
    y0 = 0.65 * h
    parts = []
    for el in elements:
        md = (el or {}).get("metadata") or {}
        c = md.get("coordinates") or {}
        points = c.get("points") or []
        b = _bbox(points)
        if not b:
            continue
        minx, miny, maxx, maxy = b
        cx = (minx + maxx) / 2.0
        cy = (miny + maxy) / 2.0
        if cx >= x0 and cy >= y0:
            t = (el or {}).get("text") or ""
            t = re.sub(r"\\s+", " ", t).strip()
            if t:
                parts.append(t)
    text = "\\n".join(parts).strip()
    return {"title_block_text": text, "title_block_hit_count": len(parts)}
```

— 规则引擎：标题栏正则/模板抽取（精准字段）
- 目标
  - 从 title_block_text 提取 drawing_no（图号）、drawing_title（名称/图名）、revision_no（版本/修订）等结构化字段。
- 代码执行（Python3）建议输出
  - drawing_no/String、drawing_title/String、revision_no/String
  - issues/Array[Object]（缺项/异常）
- 代码（Python3）：

```python
import re

def _first_match(patterns, text):
    for p in patterns:
        m = re.search(p, text, flags=re.IGNORECASE)
        if m:
            v = (m.group(1) or "").strip()
            if v:
                return v
    return ""

def main(title_block_text: str) -> dict:
    s = (title_block_text or "").strip()
    issues = []
    drawing_no = _first_match([
        r"图\\s*号[:：\\s]*([A-Za-z0-9\\-_.]+)",
        r"图号[:：\\s]*([A-Za-z0-9\\-_.]+)",
        r"Drawing\\s*No\\.?[:：\\s]*([A-Za-z0-9\\-_.]+)"
    ], s)
    drawing_title = _first_match([
        r"图\\s*名[:：\\s]*([^\\n]+)",
        r"名称[:：\\s]*([^\\n]+)",
        r"Drawing\\s*Title[:：\\s]*([^\\n]+)"
    ], s)
    revision_no = _first_match([
        r"版\\s*本[:：\\s]*([A-Za-z0-9\\-_.]+)",
        r"修订[:：\\s]*([A-Za-z0-9\\-_.]+)",
        r"Rev\\.?[:：\\s]*([A-Za-z0-9\\-_.]+)"
    ], s)
    if not drawing_no:
        issues.append({"code": "MISSING_DRAWING_NO", "level": "MUST", "message": "标题栏未识别到图号", "related_fields": ["drawing_meta.drawing_no"], "standard_refs": []})
    if not drawing_title:
        issues.append({"code": "MISSING_DRAWING_TITLE", "level": "SHOULD", "message": "标题栏未识别到图名/名称", "related_fields": ["drawing_meta.drawing_title"], "standard_refs": []})
    return {"drawing_no": drawing_no, "drawing_title": drawing_title, "revision_no": revision_no, "issues": issues}
```

====================
知识库（Dataset）配置与入库（平台内闭环）
====================
节点类型：知识检索 + HTTP 请求（Dataset API）
- 目标
  - 把“抽取文本 + 台账元数据”写入 Dify Dataset，支持语义检索与引用归因；不依赖外部向量库即可先闭环。
- 知识库配置动作（面板清单）
  - 新建 Dataset：设置名称、Embedding/索引策略（high_quality/economy）
  - 处理规则（Processing Rule）：
    - automatic（自动）
    - custom（自定义）：pre_processing_rules + segmentation（separator/max_tokens）
  - Retrieval：TopK/阈值/Rerank/Metadata Filtering（以面板为准）
- 自动入库（HTTP 请求，Dataset API）
  - URL（示例）：{{DIFY_BASE_URL}}/v1/datasets/{{DIFY_DATASET_ID}}/document/create_by_text
  - Header：Authorization: Bearer {{DIFY_DATASET_API_KEY}}；Content-Type: application/json
  - Body（自动模式示例）：
    - name：String（建议用 file_name）
    - text：String（建议用 模板转换 生成的 Markdown）
    - indexing_technique：high_quality/economy
    - process_rule：{ "mode": "automatic" }
  - Body（自定义模式示例）：
    - process_rule：{ "mode":"custom","rules":{"pre_processing_rules":[{"id":"remove_extra_spaces","enabled":true},{"id":"remove_urls_emails","enabled":true}],"segmentation":{"separator":"###","max_tokens":500}} }

====================
工具模块（建议：档案后端）
====================
节点类型：工具（OpenAPI）或 HTTP 请求
- 目标
  - 承载对象存储、关系库、目录生成、批量链接清单与打包下载等 Dify 内无法闭环的能力；Dify 主线只编排调用。
- 最小接口族（建议）
  - ingest/session、ingest/batch：已剔除（保留痕迹；本阶段回退到 Dify 单批多文件上限内处理）
  - storage/put：上传至 OSS/MinIO，返回 object_key + signed_url
  - records/upsert：写入/更新元数据
  - records/search：多字段联合查询 + facets（筛选器）
  - records/patch：纠偏写回（审计）
  - preview/thumbnail、preview/view：已剔除（保留痕迹；统一只输出 signed_url 下载链接，点击即可在线打开或下载）
  - export/catalog：目录文件生成
  - export/links：批量导出“符合条件的下载链接清单”（Markdown/CSV/JSON）
  - export/zip：批量打包下载
- 主线调用原则
  - 先 records/upsert，再写 Dataset（或写 Dataset 后回写 records，二者保持幂等关联）
  - 所有对外链接使用 signed_url（带时效与权限校验）

====================
智能体（Agent）
====================
节点类型：智能体
- 必填参数
  - Agent Strategy（Function Calling / ReAct；以安装策略为准）
  - Model*
  - Tools List*（为 Agent 配置可调用的工具）
  - Instruction（支持 Jinja 引用上游变量）
  - Query（接收用户输入）
  - Maximum Iterations
- 可选参数（以面板为准）
  - Memory / Window Size
- 输出（以面板为准）
  - 以节点面板标注为准

====================
Markdown→DOCX（工具型节点，若面板提供）
====================
节点类型：Markdown→DOCX
- 必填参数
  - Markdown格式文本*（绑定 String）
- 可选参数（以面板为准）
  - DOCX 模板文件
  - 输出文件名（绑定 String）
- 输出（不可调整）
  - file/File
- 实践纠错
  - 若出现校验错误：tool_parameters.docx_template_file.type value must be a list
    - 处理：删除并重建该节点（仅清空字段不一定生效）

====================
环境变量（工作流级）
====================
节点类型：环境变量
- 配置位置
  - 应用编排页的环境变量面板（逐项新增）
- 规则
  - 运行时只读（节点内仅绑定使用）
- 常用变量（项目约定，可扩展）
  - CFG_MAX_SNIPPETS（Number）
  - CFG_WINDOW（Number）
  - CFG_MAX_CONTROL_POINTS（Number）
  - CFG_REPLY_CHUNK_SIZE（Number）
  - CFG_MAX_REPLY_CHUNKS（Number）
  - CFG_USE_KB（Boolean）

---

# 常用节点配方（可直接复用的 PPD 模板）

## 配方 1：知识库问答（Chatflow）
1) 变量路径清单（示例）
- 用户输入/sys.query/String
- 知识检索（KB）/result/Array[Object]
- LLM（回答）/text/String

2) 单线拓扑
知识库问答：1 用户输入--2 知识检索（KB）--3 LLM（回答）--4 回答

3) 节点配置要点
### 2) 知识检索（KB）
节点类型：知识检索
- 查询文本：用户输入/sys.query/String
- 知识库：在面板选择目标 KB
### 3) LLM（回答）
节点类型：LLM
- 输入变量：
  - query：用户输入/sys.query/String
- 上下文/Context Variables：绑定 知识检索（KB）/result/Array[Object]

## 配方 2：多文件混合处理（Workflow/Chatflow 通用）
目标：用户一次上传混合文件（图片+文档），图片走多模态 LLM，文档走文档提取器。

1) 变量路径清单（示例）
- 用户输入/sys_files/Array[File]
- 列表操作器（取图片）/result/Array[File]
- 列表操作器（取文档）/result/Array[File]
- 迭代（逐张图片）/output/Array[String]
- 迭代（逐份文档）/output/Array[String]
- 变量聚合器（结果合并）/final_results/Array[String]

2) 单线拓扑
混合文件处理：1 用户输入--2 列表操作器（取图片）--3 迭代（逐张图片）--6 变量聚合器（结果合并）--7 输出
混合文件处理：1 用户输入--4 列表操作器（取文档）--5 迭代（逐份文档）--6 变量聚合器（结果合并）--7 输出

3) 节点配置要点
### 2) 列表操作器（取图片）
节点类型：列表操作器
- 输入变量：用户输入/sys_files/Array[File]
- Filter Conditions：type = image
### 4) 列表操作器（取文档）
节点类型：列表操作器
- 输入变量：用户输入/sys_files/Array[File]
- Filter Conditions：type = document
### 3) 迭代（逐张图片）
节点类型：迭代
- 输入列表：列表操作器（取图片）/result/Array[File]
- 迭代内：LLM（视觉理解）
- 迭代输出映射：LLM（视觉理解）/text/String
### 5) 迭代（逐份文档）
节点类型：迭代
- 输入列表：列表操作器（取文档）/result/Array[File]
- 迭代内：文档提取器--LLM（文本分析）
- 迭代输出映射：LLM（文本分析）/text/String
### 6) 变量聚合器（结果合并）
节点类型：变量聚合器
- 输出变量：
  - final_results：Array[String]
- 候选变量：
  - 迭代（逐张图片）/output/Array[String]
  - 迭代（逐份文档）/output/Array[String]

## 配方 3：参数提取→HTTP/工具调用
目标：把用户自然语言变成结构化参数，供 HTTP 请求或工具节点使用。

1) 变量路径清单（示例）
- 用户输入/sys.query/String
- 参数提取器（抽参）/__is_success/Number
- 参数提取器（抽参）/__reason/String
- 参数提取器（抽参）/<param_1>/String
- HTTP 请求（调用外部API）/.../text String（以面板为准）

2) 单线拓扑
抽参调用：1 用户输入--2 参数提取器（抽参）--3 条件分支（抽参成功？）--4 HTTP 请求（调用外部API）--5 输出

3) 节点配置要点
### 2) 参数提取器（抽参）
节点类型：参数提取器
- Input Variable：用户输入/sys.query/String
- 提取参数：与下游 HTTP/工具所需参数逐项对齐
### 3) 条件分支（抽参成功？）
节点类型：条件分支
- IF：参数提取器（抽参）/__is_success/Number Is 1
- ELSE：输出错误信息（可用 LLM/模板转换/回答）
