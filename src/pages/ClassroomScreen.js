import React, { useMemo } from 'react';
import { View, Text, Pressable } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { BookOpen, UserPlus, FolderPlus } from 'lucide-react-native';
import Screen from '../components/layout/Screen';
import ClassCard from '../components/cards/ClassCard';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useAuth, useStorageVersion } from '../context/AuthContext';
import useLoading from '../hooks/useLoading';
import useClassModals from '../hooks/useClassModals';
import { classesFor, professorOf } from '../services/classes';
import { toast } from '../utils/toast';

/**
 * Classroom: the classes you're enrolled in (student) or teaching
 * (faculty), with Join/Create actions.
 */
export default function ClassroomScreen({ navigation }) {
  const { user } = useAuth();
  const version = useStorageVersion();
  const loading = useLoading();
  const { openJoin, openCreate, modals } = useClassModals();

  const classes = useMemo(() => classesFor(user), [user, version]);
  const isFaculty = user.role === 'faculty';

  const copyCode = async (code) => {
    try {
      await Clipboard.setStringAsync(code);
      toast.success('Join code copied', code);
    } catch {
      toast.info('Join code', code);
    }
  };

  return (
    <Screen
      title="Classrooms"
      onMenu={() => navigation.openDrawer()}
      onAvatar={() => navigation.navigate('Profile')}
    >
      <View className="px-4 pt-5">
        {/* primary action */}
        <View className="mb-5">
          {isFaculty ? (
            <Button label="Create class" icon={FolderPlus} onPress={openCreate} />
          ) : (
            <Button
              label="Join class"
              icon={UserPlus}
              variant="butter"
              onPress={openJoin}
            />
          )}
        </View>

        {loading ? (
          <View>
            <CardSkeleton />
            <CardSkeleton />
          </View>
        ) : classes.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={isFaculty ? 'No classes yet' : 'You are not in any class'}
            message={
              isFaculty
                ? 'Create your first class and share the join code with your students.'
                : 'Ask your professor for the class code, then tap Join class.'
            }
          >
            <Button
              label={isFaculty ? 'Create class' : 'Join class'}
              small
              variant={isFaculty ? 'primary' : 'butter'}
              onPress={isFaculty ? openCreate : openJoin}
            />
          </EmptyState>
        ) : (
          classes.map((cls) => (
            <ClassCard
              key={cls.id}
              cls={cls}
              professorName={professorOf(cls.id)?.name}
              showCode={isFaculty}
              onCopyCode={() => copyCode(cls.joinCode)}
              onPress={() => navigation.navigate('ClassDetail', { classId: cls.id })}
            />
          ))
        )}
      </View>

      {modals}
    </Screen>
  );
}
