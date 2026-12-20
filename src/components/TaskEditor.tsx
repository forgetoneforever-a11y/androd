import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, TextInput, TouchableOpacity,
  Switch, StyleSheet, Platform, KeyboardAvoidingView,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import type { Task, TaskDraft } from '../types';

interface Props {
  visible: boolean;
  task: Task | null;
  onClose: () => void;
  onSave: (draft: TaskDraft) => Promise<void>;
}

export default function TaskEditor({ visible, task, onClose, onSave }: Props) {
  const [title, setTitle] = useState('');
  const [time, setTime] = useState(new Date());
  const [repeatDaily, setRepeatDaily] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle(task?.title ?? '');
    const next = new Date();
    next.setHours(task?.hour ?? 9, task?.minute ?? 0, 0, 0);
    setTime(next);
    setRepeatDaily(task?.repeatDaily ?? false);
    setPickerVisible(false);
  }, [visible, task]);

  async function save() {
    const clean = title.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      await onSave({
        title: clean,
        hour: time.getHours(),
        minute: time.getMinutes(),
        repeatDaily,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.heading}>{task ? 'Изменить задачу' : 'Новая задача'}</Text>

          <Text style={styles.label}>Название задачи</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Например, подготовить уроки"
            placeholderTextColor="#737B85"
            maxLength={100}
            returnKeyType="done"
            style={styles.input}
          />

          <Text style={styles.label}>Время напоминания</Text>
          <TouchableOpacity style={styles.timeButton} onPress={() => setPickerVisible(true)}>
            <Text style={styles.timeText}>
              {String(time.getHours()).padStart(2, '0')}:{String(time.getMinutes()).padStart(2, '0')}
            </Text>
            <Text style={styles.timeHint}>Изменить время</Text>
          </TouchableOpacity>

          {pickerVisible && (
            <DateTimePicker
              value={time}
              mode="time"
              is24Hour
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(event, selected) => {
                if (Platform.OS === 'android') setPickerVisible(false);
                if (selected) setTime(selected);
              }}
            />
          )}

          <View style={styles.repeatRow}>
            <View>
              <Text style={styles.repeatTitle}>Повторять ежедневно</Text>
              <Text style={styles.repeatHint}>Напоминать каждый день</Text>
            </View>
            <Switch
              value={repeatDaily}
              onValueChange={setRepeatDaily}
              trackColor={{ false: '#343B44', true: '#347E82' }}
              thumbColor={repeatDaily ? '#65C9CC' : '#AAB1BA'}
            />
          </View>

          <TouchableOpacity
            disabled={!title.trim() || saving}
            style={[styles.saveButton, (!title.trim() || saving) && styles.disabled]}
            onPress={save}
          >
            <Text style={styles.saveText}>{saving ? 'Сохранение…' : 'Сохранить задачу'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={styles.cancelButton}>
            <Text style={styles.cancelText}>Отмена</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#000000A8' },
  sheet: { backgroundColor: '#151A20', paddingHorizontal: 22, paddingTop: 12, paddingBottom: 34, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { width: 42, height: 4, borderRadius: 4, backgroundColor: '#414A55', alignSelf: 'center', marginBottom: 20 },
  heading: { color: '#F4F7F8', fontSize: 24, fontWeight: '800', marginBottom: 24 },
  label: { color: '#AAB3BD', fontSize: 13, fontWeight: '600', marginBottom: 9 },
  input: { backgroundColor: '#20272F', color: '#F4F7F8', borderRadius: 14, paddingHorizontal: 15, paddingVertical: 15, fontSize: 15, marginBottom: 22 },
  timeButton: { backgroundColor: '#20272F', borderRadius: 14, padding: 15, marginBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timeText: { color: '#65C9CC', fontSize: 25, fontWeight: '800', fontVariant: ['tabular-nums'] },
  timeHint: { color: '#87919C', fontSize: 12 },
  repeatRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 25 },
  repeatTitle: { color: '#F4F7F8', fontSize: 14, fontWeight: '700' },
  repeatHint: { color: '#7F8994', fontSize: 12, marginTop: 4 },
  saveButton: { backgroundColor: '#65C9CC', borderRadius: 14, padding: 16, alignItems: 'center' },
  disabled: { opacity: 0.45 },
  saveText: { color: '#081113', fontSize: 15, fontWeight: '800' },
  cancelButton: { padding: 14, alignItems: 'center', marginTop: 5 },
  cancelText: { color: '#9AA3AD', fontSize: 14, fontWeight: '600' },
});
