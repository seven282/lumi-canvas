// Bilingual glossary, part 2 (v1.6.26): panels, AI generation,
// UI design, export and sentence vocabulary. Same packed format
// and rules as i18n-glossary.ts — one dictionary, longest match
// wins, user content is never routed through it (docs/I18N.md).
export const GLOSSARY_B = `
属性=Properties|检查器=Inspector|面板=Panel|弹窗=Dialog|对话框=Dialog|抽屉=Drawer|侧栏=Sidebar
顶栏=Top bar|左栏=Left rail|底栏=Bottom bar|工具栏=Toolbar|工具=Tool|手型工具=Hand tool|文字工具=Text tool
形状菜单=Shape menu|图形菜单=Shape menu|更多工具=More tools|对齐工具=Align tools|选择工具=Select tool
连线=Connector|连线标签=Connector label|端口=Port|节点=Node|边缘=Edge|箭头=Arrow|直线=Line|曲线=Curve
虚线=Dashed|实线=Solid|点线=Dotted|线宽=Line width|端点=Endpoint|起点=Start point|终点=End point
宽度=Width|高度=Height|尺寸=Size|画板尺寸=Artboard size|位置=Position|坐标=Coordinates|原点=Origin
网格=Grid|点阵=Dot grid|网格密度=Grid density|标尺=Ruler|安全区=Safe area|出血=Bleed|边距=Margin
内边距=Padding|外边距=Margin|圆角半径=Corner radius|边框=Border|边框颜色=Border colour|投影=Shadow
渐变=Gradient|纯色=Solid colour|色板=Swatches|取色=Colour picker|吸管=Eyedropper|色相=Hue|饱和度=Saturation
明度=Brightness|对比度=Contrast|亮度=Brightness|曝光=Exposure|色温=Colour temperature|色调=Tone
滤镜=Filter|特效=Effects|蒙版=Mask|混合模式=Blend mode|正片叠底=Multiply|滤色=Screen|叠加=Overlay
图层样式=Layer style|文字图层=Text layer|图片图层=Image layer|背景图层=Background layer|描边图层=Stroke layer
形状图层=Shape layer|添加图层=Add layer|删除图层=Delete layer|复制图层=Duplicate layer|图层顺序=Layer order
参考图标注=Reference annotations|标注=Annotation|批注意见=Annotation notes|圈注=Circle annotation
主体资产包=Subject pack|主体资产库=Subject library|主体参考=Subject reference|辅助图=Supporting image
主图=Main image|音色=Voice timbre|引用=Reference|提及=Mention|风格参考=Style reference|风格预设=Style presets
风格迁移=Style transfer|统一风格=Unify style|扩图=Outpaint|扩图预设=Outpaint presets|精修=Refine
图片精修=Image refinement|局部重绘=Inpaint|换脸=Face swap|锁脸=Face lock|一致性=Consistency
强度=Strength|种子=Seed|随机种子=Random seed|参数=Parameters|参数预设=Parameter presets|预设=Preset
模型=Model|采样=Sampling|步数=Steps|引导系数=Guidance|分辨率=Resolution|清晰度=Sharpness
高清=HD|超清=UHD|原图=Original|缩略图=Thumbnail|封面=Cover|智能封面=Smart cover|设为封面=Set as cover
上传参考图=Upload reference|上传图片=Upload image|上传音频=Upload audio|拖放文件=Drop files
选择文件=Choose file|文件=File|文件夹=Folder|文件名=File name|文件大小=File size|格式=Format
图片格式=Image format|导出格式=Export format|导出设置=Export settings|导出全部=Export all
导出选中=Export selection|资产包=Asset pack|分镜说明=Storyboard notes|镜头表=Shot list|打印镜头表=Print shot list
代码导出=Code export|导出代码=Export code|令牌=Tokens|设计令牌=Design tokens|令牌导出=Token export
变量=Variables|组件=Component|组件库=Component library|组件使用统计=Component usage|变体=Variant
变体矩阵=Variant matrix|状态矩阵=State matrix|断点=Breakpoint|响应式=Responsive|原型=Prototype
原型流程=Prototype flow|流程检查=Flow check|预检=Preflight|自动修复=Auto-fix|修复建议=Fix suggestions
设计模式=Design mode|走查清单=Review checklist|清单检查=Checklist|无障碍=Accessibility|对比度检查=Contrast check
触控目标=Touch target|热区=Hotspot|热点=Hotspot|交互=Interaction|动效=Motion|过渡=Transition
缓动=Easing|关键帧=Keyframe|帧=Frame|帧率设置=Frame rate|时间轴=Timeline|轨道=Track|片段=Clip
图文成片=Slideshow video|成片=Final video|预览播放=Preview playback|逐帧=Frame by frame|循环播放=Loop playback
配音轨=Voice track|音乐轨=Music track|字幕轨=Subtitle track|对齐字幕=Align subtitles|台词表=Dialogue list
情绪曲线=Emotion curve|节奏=Rhythm|节拍点=Beat points|音乐建议=Music suggestions|音量=Volume|静音=Mute
混音=Mixing|淡入=Fade in|淡出=Fade out|波形=Waveform|音频时长=Audio duration|录音=Recording
语音=Voice|朗读=Read aloud|合成=Synthesize|转文字=Transcribe|识别=Recognize|翻译=Translate
提示词翻译=Prompt translation|结构化提示词=Structured prompt|版本对比=Version compare|评分=Score
提示词评分=Prompt score|提示词历史=Prompt history|提示词收藏=Prompt favourites|收藏入口=Favourites entry
智能标签=Smart tags|智能相册=Smart albums|相册=Album|智能命名=Smart naming|自动命名=Auto naming
批量改名=Batch rename|改名建议=Rename suggestions|查重=Duplicate check|相似图片=Similar images
项目健康=Project health|健康检查=Health check|完整度=Completeness|缺失=Missing|待补=To fill in
依赖=Dependencies|前置=Prerequisite|后置=Follow-up|关键路径=Critical path|里程碑=Milestone
排期=Schedule|工期=Duration|开始日期=Start date|结束日期=End date|负责人字段=Owner field
看板视图=Board view|日历视图=Calendar view|甘特视图=Gantt view|画布视图=Canvas view|列表视图=List view
分组框=Group frame|智能布局=Smart layout|自动布局=Auto layout|布局=Layout|排版=Layout|横排=Row
竖排=Column|分列=Columns|宫格=Grid|瀑布流=Masonry|居左=Left|居右=Right|两端对齐=Justify
行距=Line spacing|段距=Paragraph spacing|首行缩进=First-line indent|项目符号=Bullets|编号列表=Numbered list
引用块=Blockquote|代码块=Code block|链接=Link|插入链接=Insert link|打开链接=Open link|复制链接=Copy link
输入文字=Enter text|输入名称=Enter a name|输入关键词=Enter keywords|输入提示词=Enter a prompt
搜索项目=Search projects|搜索模板=Search templates|命令面板=Command palette|命令=Command
最近打开=Recently opened|最近编辑=Recently edited|创建时间=Created|更新时间=Updated|修改时间=Modified
创建者=Creator|编辑者=Editor|所有者=Owner|成员=Members|邀请=Invite|共享=Share|公开=Public|私有=Private
草稿=Draft|定稿=Final|终稿=Final draft|初稿=First draft|版本记录=Version log|回滚=Roll back|还原=Restore
撤销删除=Undo delete|恢复删除=Restore deleted|彻底删除=Delete forever|清空全部=Clear all
确认删除=Confirm delete|删除所选=Delete selection|复制所选=Duplicate selection|移动所选=Move selection
锁定所选=Lock selection|隐藏所选=Hide selection|导出所选=Export selection|对齐所选=Align selection
已选卡片=Selected cards|未选=None selected|选择卡片=Select a card|选中卡片=Selected card
当前卡片=Current card|源卡片=Source card|目标卡片=Target card|关联卡片=Linked cards|引用卡片=Referenced card
新建卡片=New card|添加卡片=Add card|删除卡片=Delete card|复制卡片=Duplicate card|卡片名称=Card name
卡片类型=Card type|卡片状态=Card status|卡片备注=Card notes|卡片标签=Card tags|卡片颜色=Card colour
颜色标记=Colour mark|标记=Mark|星标=Star|置顶=Pin|取消置顶=Unpin|已置顶=Pinned|归档=Archive
取消归档=Unarchive|移入回收站=Move to trash|从回收站恢复=Restore from trash|回收站为空=Trash is empty
暂无=Nothing yet|暂无数据=No data yet|暂无记录=No records yet|还没有=None yet|还没有镜头=No shots yet
画布还是空的=The canvas is empty|先建一张卡=Create a card first|空状态=Empty state|加载中=Loading
读取中=Loading|处理中=Processing|等待中=Waiting|排队中=Queued|运行中=Running|已完成=Completed
已取消=Cancelled|已暂停=Paused|已过期=Expired|已失效=Invalid|不可用=Unavailable|可用=Available
网络=Network|网络不稳=Unstable network|断网=Offline|重连=Reconnect|服务器=Server|本地=Local
本地缓存=Local cache|缓存=Cache|清掉本地缓存=Clear local cache|服务器上的数据=Data on the server
不受影响=unaffected|你的项目和卡片都还在=Your projects and cards are still here|先重新加载试试=Try reloading first
还不行就=If that does not work|退出重进=Reopen the app|换个网络再试=Try another network
刚才的操作没成功=That action did not go through|内容还在=Your content is safe|请再试一次=Please try again
操作成功=Done|操作失败=Action failed|保存失败=Save failed|读取失败=Load failed|图片读取失败=Image failed to load
确认这张卡的图片能打开=Check that this card image opens|生成队列正在跑=Generation queue is running
等这一批跑完=Wait for this batch to finish|太频繁=Too frequent|已达上限=Limit reached|请稍后再试=Try again later
服务繁忙=Service busy|格式不合法=Invalid format|内容不能为空=Content cannot be empty|名称不能为空=Name cannot be empty
请选择=Please select|请输入=Please enter|请确认=Please confirm|是否=Whether|确定要=Are you sure you want to
此操作不可撤销=This cannot be undone|将永久删除=will be permanently deleted|无法恢复=cannot be recovered
点击空白处关闭=Click outside to close|按 Esc 关闭=Press Esc to close|拖到画布上=Drag onto the canvas
松开鼠标放置=Release to place|滚轮缩放=Scroll to zoom|双指缩放=Pinch to zoom|空格拖动=Space-drag to pan
按住空格=Hold Space|快捷键冲突=Shortcut conflict|自定义快捷键=Custom shortcuts|恢复默认=Reset to defaults
默认设置=Default settings|偏好设置=Preferences|外观=Appearance|行为=Behaviour|通知=Notifications
提醒=Reminders|备份提醒=Backup reminders|卡片提醒=Card reminders|稍后提醒=Remind me later|忽略=Dismiss
不再提醒=Do not remind again|知道了=Got it|我知道了=Got it|查看详情=View details|详情=Details
展开=Expand|收起=Collapse|展开全部=Expand all|收起全部=Collapse all|显示更多=Show more|显示更少=Show less
高级=Advanced|高级设置=Advanced settings|基础=Basic|常规=General|其他设置=Other settings
关于本应用=About this app|本版=In this version|更新日志=Changelog|检查更新=Check for updates|已是最新=Up to date
反馈=Feedback|报告问题=Report a problem|意见反馈=Feedback|联系我们=Contact us|隐私=Privacy|条款=Terms
`;
