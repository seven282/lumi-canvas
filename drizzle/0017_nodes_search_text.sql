ALTER TABLE nodes ADD COLUMN search_text TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE nodes SET search_text = title
  || ' ' || coalesce(CASE WHEN json_valid(data) THEN json_extract(data, '$.category') END, '')
  || ' ' || coalesce(CASE WHEN json_valid(data) THEN json_extract(data, '$.tags') END, '')
  || ' ' || coalesce(CASE WHEN json_valid(data) THEN json_extract(data, '$.alias') END, '')
  || ' ' || coalesce(CASE WHEN json_valid(data) THEN json_extract(data, '$.prompt') END, '')
  || ' ' || coalesce(CASE WHEN json_valid(data) THEN json_extract(data, '$.description') END, '')
  || ' ' || coalesce(CASE WHEN json_valid(data) THEN json_extract(data, '$.voice') END, '');
--> statement-breakpoint
CREATE TRIGGER nodes_search_text_insert AFTER INSERT ON nodes BEGIN
  UPDATE nodes SET search_text = NEW.title
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.category') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.tags') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.alias') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.prompt') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.description') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.voice') END, '')
  WHERE id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER nodes_search_text_update AFTER UPDATE OF title, data ON nodes
WHEN NEW.title IS NOT OLD.title OR NEW.data IS NOT OLD.data BEGIN
  UPDATE nodes SET search_text = NEW.title
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.category') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.tags') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.alias') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.prompt') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.description') END, '')
    || ' ' || coalesce(CASE WHEN json_valid(NEW.data) THEN json_extract(NEW.data, '$.voice') END, '')
  WHERE id = NEW.id;
END;
--> statement-breakpoint
CREATE INDEX idx_nodes_search_text ON nodes (search_text);
