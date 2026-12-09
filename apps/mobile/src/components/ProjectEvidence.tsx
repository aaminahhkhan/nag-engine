import { createElement, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { checkSavedFilename, type FileClue, type SavedFileCheck, FILE_SCAN_LIMIT, findFileClues, normalizeFileClue, type ProjectFileEvidence } from '@foundation/core';
import { theme } from '../theme/theme';
import { StudyAction } from './StudySessionForm';

export default function ProjectEvidence({saved, title, disabled, onChange}: {
  saved?: ProjectFileEvidence; title: string; disabled: boolean;
  onChange: (value: ProjectFileEvidence | undefined) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [manual, setManual] = useState('');
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<ReturnType<typeof findFileClues> | null>(null);
  const [checkedAt, setCheckedAt] = useState(0);
  const [recheck,setRecheck] = useState<{result:SavedFileCheck;at:number;name:string}|null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pendingClue, setPendingClue] = useState<ProjectFileEvidence | null>(null);
  const web = Platform.OS === 'web' && typeof document !== 'undefined' && 'webkitdirectory' in document.createElement('input');

  function clearReview() {
    setResult(null); setCheckedAt(0); setStatus(''); setManual(''); setConfirmRemove(false); setRecheck(null); setPendingClue(null);
  }

  function folderChooser(label:string, inspect:(files:FileList)=>void) {
    return createElement('input', {
      type:'file',webkitdirectory:'','aria-label':label,disabled,
      onChange:(event:{currentTarget:HTMLInputElement})=>{
        const input=event.currentTarget;
        try {if (input.files) inspect(input.files);}
        finally {input.value='';}
      },
      style:{color:theme.colors.textSecondary,maxWidth:'100%',minHeight:36},
    });
  }

  function metadata(files: FileList): ArrayLike<FileClue> {
    // Keep the FileList only within this synchronous call. Do not touch the optional
    // relative path, read bytes, upload anything, or keep a file or directory handle.
    return {
      length:files.length,
      ...Object.fromEntries(Array.from({length:Math.min(files.length,FILE_SCAN_LIMIT)},(_,i)=>[
        i,{name:files[i].name,modifiedAt:files[i].lastModified},
      ])),
    };
  }

  function inspect(files: FileList) {
    setCheckedAt(Date.now());
    setResult(findFileClues(metadata(files),phrase));
    setStatus('');
    setRecheck(null);
  }

  function addManual() {
    const clue = normalizeFileClue(manual, null);
    if (!clue) { setStatus('Enter the filename only, without any folders or path.'); return; }
    setPendingClue({...clue, checkedAt: Date.now(),source:'manual'});
  }

  return <View style={styles.panel}>
    <StudyAction label={open ? 'Hide file evidence' : 'File evidence'} onPress={() => {
      if (open) clearReview();
      setOpen(!open);
    }} disabled={disabled} />
    {saved && <Text style={styles.note}>File clue: {saved.name}. This does not mark {title} complete.</Text>}
    {open && <>
      <Text style={styles.note}>Save one filename as a clue. LifeQuest does not open, upload, or monitor your files.</Text>
      {pendingClue ? <View style={styles.panel}>
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {saved ? 'Replace “'+saved.name+'” with “'+pendingClue.name+'”?' : 'Save “'+pendingClue.name+'” as the file clue?'}
        </Text>
        <Text style={styles.note}>This won’t change your file or mark the card complete.</Text>
        <StudyAction label={saved ? 'Replace file clue' : 'Confirm file clue'} disabled={disabled} onPress={() => {
          void onChange(pendingClue).then(ok => { if (ok) clearReview(); });
        }} />
        <StudyAction label="Discard file clue draft" disabled={disabled} onPress={clearReview} />
      </View> : <>
      {saved && <View style={styles.panel}>
        <Text style={styles.note}>{saved.source==='folder'?'Filename checked':'Recorded'} {new Date(saved.checkedAt).toLocaleString()}. Ask X “File clue for {title}” to recall it.</Text>
        {saved.modifiedAt !== null && <Text style={styles.note}>File last modified {new Date(saved.modifiedAt).toLocaleString()}</Text>}
        {web && !confirmRemove && <>
          <Text style={styles.note}>Select a folder to check whether this filename is still there. LifeQuest reads names only.</Text>
          {folderChooser('Choose folder to recheck saved filename',files=>{
            setStatus('');setResult(null);
            setRecheck({result:checkSavedFilename(metadata(files),saved.name),at:Date.now(),name:saved.name});
          })}
          {recheck?.name===saved.name && <>
            <Text accessibilityLiveRegion="polite" style={styles.note}>
              {recheck.result.kind==='found'?'Found one file with this name. Its contents were not checked.':
                recheck.result.kind==='ambiguous'?'More than one file has this name. Choose a narrower folder to check.':
                recheck.result.kind==='incomplete'?'This folder has over 1,000 files. Choose a smaller folder for a reliable check.':
                'This filename wasn’t found in the folder you chose. The saved clue hasn’t changed.'}
            </Text>
            {recheck.result.kind==='found' && <StudyAction label="Save folder check" disabled={disabled} onPress={()=>{
              if(recheck.result.kind!=='found')return;
              void onChange({...recheck.result.file,source:'folder',checkedAt:recheck.at}).then(ok=>{if(ok)clearReview();});
            }}/>}
          </>}
        </>}
        {confirmRemove ? <>
          <Text style={styles.note}>Remove the clue from this card? Your file won’t change.</Text>
          <StudyAction label="Remove saved clue" disabled={disabled} onPress={() => {
            void onChange(undefined).then(ok => { if (ok) clearReview(); });
          }} />
          <StudyAction label="Keep saved clue" onPress={() => setConfirmRemove(false)} />
        </> : <StudyAction label="Forget saved clue" disabled={disabled} onPress={() => setConfirmRemove(true)} />}
      </View>}
      {web && <>
        <Text style={styles.note}>On a computer, choose one folder to check now. Nothing is saved unless you pick a match below.</Text>
        <TextInput accessibilityLabel="Words to find in filenames" placeholder="e.g. Grade 10 test" value={phrase}
          maxLength={80} onChangeText={value => { setPhrase(value); setResult(null); }} style={styles.input} />
        {/[\p{L}\p{N}]/u.test(phrase) && folderChooser('Choose a folder to check',inspect)}
        {result && <>
          <Text accessibilityLiveRegion="polite" style={styles.note}>
            {result.matches.length
              ? 'Possible matches. Even a recent draft may not be finished.'
              : 'No matching names found. That does not mean your work is unfinished.'}
            {result.limited ? ' Only the first 1,000 entries and up to 10 matches are shown.' : ''}
          </Text>
          {result.matches.map(clue => <View key={JSON.stringify(clue)}>
            {clue.modifiedAt !== null && <Text style={styles.note}>{new Date(clue.modifiedAt).toLocaleString()}</Text>}
            <StudyAction label={'Save clue: '+clue.name} disabled={disabled} onPress={() => {
              setPendingClue({...clue, checkedAt,source:'folder'});
            }} />
          </View>)}
          <StudyAction label="Clear folder results" onPress={clearReview} />
        </>}
      </>}
      <TextInput accessibilityLabel="Filename to record manually" placeholder="Or enter a filename" value={manual}
        onChangeText={setManual} maxLength={180} style={styles.input} />
      <StudyAction label="Review filename" disabled={disabled || !manual.trim()} onPress={addManual} />
      {!!status && <Text accessibilityLiveRegion="polite" style={styles.note}>{status}</Text>}
      </>}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  panel: {gap:6, paddingTop:6, borderTopWidth:1, borderColor:theme.colors.border},
  note: {color:theme.colors.textSecondary,fontSize:14,lineHeight:20},
  input: {minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,paddingHorizontal:10,
    backgroundColor:theme.colors.surface,color:theme.colors.textPrimary},
});
