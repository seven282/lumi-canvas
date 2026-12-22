// Callback prop names used across the app (generated from
// client/src on*/set* identifiers); autoProps exposes them
// as own keys so JSX spread ({...props}) keeps the spies.
/** Callback prop names used across the app; autoProps exposes
 *  them as own keys so JSX spread ({...props}) keeps the
 *  spies instead of dropping them. */
export const CALLBACK_NAMES = (
  "onAbort onAccent onAction onActiveLayer onAddOverlay onAddShot onApplied onApply " +
  "onApplyAsset onApplyMusic onApplySubtitleSize onApplySubtitleStyle onAspect onAudioChosen onAutoBackupChange onBackupNow " +
  "onBatchImageTool onBatchShotData onBlocked onBlur onCancelExport onCancelText onCanvasBg onCanvasPointerDown " +
  "onCanvasPointerMove onChange onClearPlan onClick onClip onClipRef onClose onCloseBatchImageTool " +
  "onCloseBoardView onCloseMenu onCommitText onConnect onContextMenu onCopy onCreate onCreateAngleSlots " +
  "onCreateCharacter onCreateFilmShots onCreateSlots onCreateSubject onCreated onCutout onDelete onDeleteClip " +
  "onDeleteGroupContents onDeleteOverlay onDetectDuplicates onDismiss onDismissBackupReminder onDismissCardReminder onDoubleClick onDown " +
  "onDownloadFinal onDownscaled onDragEnd onDragOver onDragStart onDrop onDropNode onDuplicate " +
  "onDuplicateOverlay onEdit onEditImage onEditImageText onElementPointerDown onElementPointerMove onElementPointerUp onEnded " +
  "onErr onError onExit onExport onExportAss onExportEditList onExportFilm onExportGroup " +
  "onExportGroupMarkdown onExportGroupPng onExportLottie onExportPng onExportSrt onExportStoryboardBatch onExportWorkflow onExtended " +
  "onFav onFileChosen onFinish onFit onFlip onFocus onFormat onFullscreen " +
  "onGenerate onGenerateFromCard onGenerateShots onGridDensity onHandleDown onHandleKey onHide onImportFile " +
  "onInputChange onInsert onInsertAndLink onInsertExample onInstruction onJump onKey onKeyDown " +
  "onKeyUp onLayerAction onLine onLink onLoad onLoadedMetadata onLocate onLog " +
  "onLottieChosen onMode onModelChange onMouseDown onMouseEnter onMouseLeave onMove onMoveOverlay " +
  "onMsg onMultiAngle onMutate onNodePointerDown onNotice onOpacity onOpenAi onOpenAnim " +
  "onOpenAssets onOpenBackup onOpenCalendar onOpenFrames onOpenGantt onOpenHelp onOpenHistory onOpenKanban " +
  "onOpenModelSettings onOpenPrototype onOpenSettings onOpenShortcuts onOpenStory onOpenTools onOpenUiDesign onOpenVariants " +
  "onPaste onPasteText onPatch onPatchBuiltin onPatchOverlay onPause onPick onPickAudio " +
  "onPickClip onPickImage onPickLottie onPlace onPlaced onPlay onPointer onPointerCancel " +
  "onPointerDown onPointerLeave onPointerMove onPointerUp onPosition onPreview onPreviewNode onPrimary " +
  "onProgress onPx onQuality onRedo onRefSelected onRefineImage onRejection onRemove " +
  "onRemoveImage onRemoveMention onRemoveSkill onRemoveUpload onReorder onReorderCardLayers onReplace onResizeBy " +
  "onResizePointerDown onRestore onRetryLoad onReuse onRun onRunAbTest onRunAiRename onRunViews " +
  "onSafe onSave onSaveCardText onSaveManual onSaveRef onSaveTemplate onScale onScroll " +
  "onSearchNavChange onSearchNavStep onSeek onSelType onSelect onSelectCard onSelectElement onSelectGen " +
  "onSelectLayer onSelectNode onSelectShot onSend onSetData onSetDue onSetFrame onSetStatus " +
  "onSettled onShapeStyle onSkip onSnap onSplit onStagePointerDown onStagePointerMove onStagePointerUp " +
  "onStartPresentation onStatusFilter onStep onStudioAction onStyleRefChange onSubmit onSuccess onSwitch " +
  "onSwitchBoard onSyncDismiss onSyncNow onSyncRefresh onTab onTabChange onTemplateFirst onText " +
  "onTextStyle onTimeUpdate onToggle onToggleCompare onToggleFavorite onToggleHidden onToggleInspector onToggleKey " +
  "onToggleLayerLock onToggleLock onTogglePin onToggleSafeArea onToggleShotLink onToggleSimilar onToggleSkills onToggleSmoothMode " +
  "onToggleTag onToggleTheme onToggleTouchCheck onTransition onUndo onUp onUpdateNodeData onUpdateShotData " +
  "onUpload onUse onVideoGenShots onVideoPack onVisibility onVisible onVolume onWheel " +
  "onWidthChange onWindow onZoom setActive setActiveId setActiveLayerId setActiveModelId setActivityScope " +
  "setAddTags setAiBusy setAiCreatingShots setAiError setAiFindings setAiPlan setAiResult setAiSummary " +
  "setAiText setAlbumFilter setAlbumView setAngleNodeId setAnimOpen setAnnotations setArchivedIds setAspect " +
  "setAssetsTab setAttempt setAttribute setAudioDur setAudioMixOpen setAudioPlaying setAudioTime setAutoBackup " +
  "setBarW setBaseline setBatchDialog setBatchGen setBatchImageTool setBindings setBoardId setBoardOpenMs " +
  "setBoardView setBox setBreakpointKey setBrushColor setBrushErase setBrushSize setBrushTool setBundleLimit " +
  "setBusy setBusyAction setCanRedo setCanUndo setCanvasBg setCanvasBgState setCanvasSize setCardDue " +
  "setCardSearchNav setCardStatus setCat setCategory setCleanupFilter setCollectionFilter setCollectionName setColor " +
  "setColorFilter setColorKey setCompareGenIds setCompareIds setComputing setConfirmClear setConfirmDelete setConfirmDeleteGroup " +
  "setConfirmDeleteId setConfirmDiscard setConfirmEmpty setConfirmHost setConfirmLeave setConfirmPurgeId setConfirmRestoreId setConnectFromId " +
  "setContextMenu setCount setCoverId setCreating setCrop setCursor setCustom setData " +
  "setDataPanel setDebounced setDebouncedQuery setDecontam setDesign setDirection setDirty setDismissedIds " +
  "setDone setDraft setDraftName setDragId setDraggingId setDrawer setDuplicateBusy setDuplicateGroups " +
  "setDuplicateKeeper setDuplicateMerging setEdgeInsertId setEdgeLabelDraft setEdges setEditing setEditingId setEditingTextId " +
  "setElapsed setError setExportBusy setExportMsg setExporting setExtendBusy setExtendError setExtendKeys " +
  "setFailed setFailureNoticeText setFavOnly setFavs setFeather setField setFieldErrors setFind " +
  "setFindings setFit setFormat setFrameFromGen setFreshEdgeId setFreshNodeId setGenInstruction setGenSize " +
  "setGeneratingId setGridDensity setGridDensityState setGridKey setGuideHint setGuideStep setHandTool setHandToolState " +
  "setHasDesc setHasPaint setHidden setHighlightId setHistoryBusy setHistoryVersion setHost setHours " +
  "setHovered setImageEditId setImageEditTab setImageQcOpen setImg setIndex setInpaintError setInpaintText " +
  "setInput setInset setInspectorFocus setInspectorWidth setInspectorWidthState setInstruction setInstructionB setInstructionError " +
  "setInterval setIsOnline setItem setKindFilter setLastDataTab setLayerOpacity setLayoutAnimating setLeaving " +
  "setLeftTab setLimit setLimitKey setLimits setLineDash setLink setListDragId setListOverId " +
  "setListening setLoadError setLoaded setLocale setLockOpen setLocked setLockedGuides setLongTasks " +
  "setMarquee setMaskStrokes setMention setMentionedIds setMobileView setMode setModelId setModels " +
  "setMonth setMoreFieldsOpen setMoreOpen setMounted setMuted setName setNewName setNodeThumbnail " +
  "setNotice setNoticeLeaving setOfflineCache setOfflineCacheSavedAt setOfflineQueue setOpacity setOpen setOpenGroups " +
  "setOpenPanel setOrientation setOrigin setOverId setOverlayDrag setOverrides setPad setPageLimit " +
  "setPairDiff setPanning setPct setPicked setPickerFor setPickerQuery setPlayhead setPlaying " +
  "setPngExportId setPngExportMode setPointerCapture setPointerWorld setPosition setPrefix setPresentIndex setPresenting " +
  "setPreset setPresets setPreview setPreviewBg setPreviewBusy setPreviewDark setPreviewError setPreviewId " +
  "setPreviewNode setPrinting setProfiling setProgress setPrompt setPromptFavorites setPromptHistory setProperty " +
  "setPropsOpen setPrototypeStartId setPx setQcOpen setQuality setQuery setQueryData setQueueExpanded " +
  "setQueueNow setReadOnly setRecentCards setRecentCommands setRecentSearches setRefineNodeId setReminderDays setRemoveTags " +
  "setRenameError setRenameMode setReplace setResizeMode setResizeValue setResolvedLocale setResult setReviewMode " +
  "setRightTab setRule setRunning setSafe setSaveState setScale setScript setSeed " +
  "setSeenLimitKey setSelType setSelected setSelectedDay setSelectedEdgeId setSelectedGenId setSelectedId setSelectedIdState " +
  "setSelectedIds setSelectedLayerId setSelectedShapeId setSelection setSelectionRange setSentLog setSettings setShapeLayers " +
  "setShapeMenu setSheetFrac setShot setShotExtraOpen setShowAiChat setShowAppearance setShowArchived setShowAssets " +
  "setShowBatchAlign setShowBatchMore setShowBoards setShowBookmarks setShowExportMenu setShowExportMore setShowFilm setShowFilmCraft " +
  "setShowFilters setShowGuide setShowHelp setShowHistory setShowLayers setShowMinimap setShowModelSettings setShowMore " +
  "setShowMoreTools setShowPlus setShowSafeArea setShowSearch setShowShapeMenu setShowShortcuts setShowSkills setShowStory " +
  "setShowTemplates setShowTidyMenu setShowTimeline setShowTools setShowTooltips setShowTopMore setShowTouchCheck setShowUiGenerate " +
  "setShowVideoGen setShowZoomMenu setShrink setSimilarForId setSize setSkill setSlots setSlowOpen " +
  "setSmartGroup setSmoothMode setSnap setSnapGuides setSnapX setSortMode setSpaceDown setSpeed " +
  "setSpeedDraft setStack setStageSize setStaggerBoardId setStart setState setStates setStatusFilter " +
  "setStep setStoreMode setStory setStoryError setStrength setStrengthState setStripOutline setStripShadow " +
  "setStrokes setStyleRefId setSuffix setSyncDismissedAt setTab setTagFilter setTarget setTemplateFirst " +
  "setTestNote setText setTextDraft setTextLayers setTextMenu setTextStyleOpen setTextToolArmed setTheme " +
  "setTick setTime setTimelinePreview setTimeout setTitle setTolerance setTooltipsEnabled setTransform " +
  "setTrashLimit setTrim setUiEditorId setUploads setUseReference setValueAtTime setVarValues setVariantInstruction " +
  "setVariantNodeId setVideoFocus setView setViewport setVisibleCount setVisibleLimit setVolume setWmOpacity " +
  "setWmPos setWmText setZoom " +
  ""
).split(" ").filter(Boolean);

