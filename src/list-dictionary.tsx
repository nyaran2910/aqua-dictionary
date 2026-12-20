import {
  Action,
  ActionPanel,
  Alert,
  Form,
  Icon,
  Keyboard,
  List,
  Toast,
  confirmAlert,
  showToast,
  useNavigation,
} from "@raycast/api";
import { useCallback, useEffect, useState } from "react";
import { addWord, editWord, getCustomizations, removeWord, type Customizations } from "./aqua";

function EditWordForm(props: {
  word: string;
  revision?: number;
  existingWords: string[];
  onEdited: (updated: Customizations) => void;
}) {
  const { pop } = useNavigation();

  async function handleSubmit(values: { word: string }) {
    const newWord = values.word.trim();
    if (!newWord) {
      await showToast({ style: Toast.Style.Failure, title: "Enter a word" });
      return;
    }
    if (newWord.toLowerCase() === props.word.toLowerCase()) {
      pop();
      return;
    }
    // Never allow adding a word that already exists.
    if (props.existingWords.some((existing) => existing.toLowerCase() === newWord.toLowerCase())) {
      await showToast({
        style: Toast.Style.Failure,
        title: `"${newWord}" is already in the dictionary`,
      });
      return;
    }

    const toast = await showToast({ style: Toast.Style.Animated, title: `Saving "${newWord}"…` });
    try {
      const updated = await editWord(props.word, newWord, props.revision);
      props.onEdited(updated);
      toast.style = Toast.Style.Success;
      toast.title = `Saved "${newWord}"`;
      pop();
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Could not edit word";
      toast.message = error instanceof Error ? error.message : String(error);
    }
  }

  return (
    <Form
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Save Word"
            icon={Icon.Check}
            onSubmit={(values: Form.Values) => void handleSubmit({ word: String(values.word ?? "") })}
          />
        </ActionPanel>
      }
    >
      <Form.TextField id="word" title="Word" defaultValue={props.word} placeholder="Word" />
    </Form>
  );
}

export default function Command() {
  const [data, setData] = useState<Customizations | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchText, setSearchText] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      setData(await getCustomizations());
    } catch (error) {
      await showToast({
        style: Toast.Style.Failure,
        title: "Could not load dictionary",
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const words = data?.dictionary ?? [];
  const query = searchText.trim();

  // Own filtering: empty query shows all entries; a non-empty query shows
  // only entries exactly equal to it (case-insensitive whole-string equality,
  // not substring, not fuzzy). The List itself must not filter.
  const visibleWords = query
    ? words.filter((word) => word.toLowerCase() === query.toLowerCase())
    : words;
  const exactMatch = query !== "" && visibleWords.length > 0;

  async function handleAdd(word: string) {
    // Never allow adding a word that already exists (case-insensitive).
    if (words.some((existing) => existing.toLowerCase() === word.toLowerCase())) {
      await showToast({
        style: Toast.Style.Failure,
        title: `"${word}" is already in the dictionary`,
      });
      return;
    }

    const toast = await showToast({ style: Toast.Style.Animated, title: `Adding "${word}"…` });
    try {
      setData(await addWord(word, data?.revision));
      setSearchText("");
      toast.style = Toast.Style.Success;
      toast.title = `Added "${word}"`;
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Could not add word";
      toast.message = error instanceof Error ? error.message : String(error);
      await load();
    }
  }

  async function handleRemove(word: string) {
    const confirmed = await confirmAlert({
      title: `Remove "${word}"?`,
      message: "Aqua will stop using this dictionary word on every device.",
      primaryAction: {
        title: "Remove",
        style: Alert.ActionStyle.Destructive,
      },
    });
    if (!confirmed) return;

    const toast = await showToast({ style: Toast.Style.Animated, title: `Removing "${word}"…` });
    try {
      setData(await removeWord(word, data?.revision));
      toast.style = Toast.Style.Success;
      toast.title = `Removed "${word}"`;
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Could not remove word";
      toast.message = error instanceof Error ? error.message : String(error);
      await load();
    }
  }

  return (
    <List
      filtering={false}
      isLoading={isLoading}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Search words, or type a new word to add it"
    >
      {query && !exactMatch && (
        <List.Item
          icon={Icon.PlusCircle}
          title={`Add "${query}"`}
          actions={
            <ActionPanel>
              <Action title="Add Word" icon={Icon.Plus} onAction={() => void handleAdd(query)} />
              <Action
                title="Add Word"
                icon={Icon.Plus}
                shortcut={{ modifiers: ["cmd"], key: "enter" }}
                onAction={() => void handleAdd(query)}
              />
              <Action
                title="Reload"
                icon={Icon.ArrowClockwise}
                shortcut={Keyboard.Shortcut.Common.Refresh}
                onAction={() => void load()}
              />
            </ActionPanel>
          }
        />
      )}
      {visibleWords.map((word) => (
        <List.Item
          key={word}
          icon={Icon.Text}
          title={word}
          actions={
            <ActionPanel>
              {/* Primary action is a no-op: pressing Enter on an (exact-match) entry does nothing. */}
              <Action title="No Action" onAction={() => undefined} />
              <Action.Push
                title="Edit Word"
                icon={Icon.Pencil}
                target={
                  <EditWordForm
                    word={word}
                    revision={data?.revision}
                    existingWords={words}
                    onEdited={(updated) => setData(updated)}
                  />
                }
              />
              <Action
                title="Delete Word"
                icon={Icon.Trash}
                style={Action.Style.Destructive}
                onAction={() => void handleRemove(word)}
              />
              <Action
                title="Reload"
                icon={Icon.ArrowClockwise}
                shortcut={Keyboard.Shortcut.Common.Refresh}
                onAction={() => void load()}
              />
            </ActionPanel>
          }
        />
      ))}
      {!isLoading && words.length === 0 && !query && (
        <List.EmptyView
          icon={Icon.Text}
          title="No dictionary words yet"
          description="Type a word above to add your first one."
        />
      )}
    </List>
  );
}
