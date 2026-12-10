import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { createFileRoute } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import type { NotificationSettingsDto } from '@/api/generated/model';
import {
  getGetCurrentProfileQueryKey,
  getGetNotificationSettingsQueryKey,
  useChangeCurrentPassword,
  useGetCurrentProfile,
  useGetNotificationSettings,
  useUpdateCurrentProfile,
  useUpdateNotificationSettings,
} from '@/api/generated/profile/profile';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { parseApiError } from '@/lib/api-error';
import { formatShortDate } from '@/lib/bug-ui';
import { getPasswordStrength } from '@/lib/password-strength';

export const Route = createFileRoute('/_authenticated/profile')({
  component: ProfilePage,
});

const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, 'Укажите имя')
    .max(255, 'Максимум 255 символов'),
  avatarUrl: z.string().trim().max(1024, 'Максимум 1024 символа').optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Введите текущий пароль'),
    newPassword: z
      .string()
      .min(8, 'Минимум 8 символов')
      .max(128, 'Максимум 128 символов'),
    confirmPassword: z.string().min(1, 'Повторите новый пароль'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Пароли не совпадают',
    path: ['confirmPassword'],
  });

type PasswordFormValues = z.infer<typeof passwordSchema>;

const EVENT_ROWS = [
  { key: 'bugCreated', label: 'Создание бага' },
  { key: 'bugAssigned', label: 'Назначение исполнителя' },
  { key: 'bugStatusChanged', label: 'Смена статуса бага' },
  { key: 'bugCommented', label: 'Новый комментарий' },
  { key: 'mention', label: 'Упоминание' },
  { key: 'projectInvited', label: 'Приглашение в проект' },
  { key: 'releasePublished', label: 'Публикация релиза' },
] as const;

function ProfilePage() {
  const queryClient = useQueryClient();
  const profileQuery = useGetCurrentProfile();
  const settingsQuery = useGetNotificationSettings();

  const updateProfile = useUpdateCurrentProfile();
  const changePassword = useChangeCurrentPassword();
  const updateSettings = useUpdateNotificationSettings();

  const profile = profileQuery.data;

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: '', avatarUrl: '' },
  });

  const passwordForm = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const [notifSettings, setNotifSettings] = useState<NotificationSettingsDto>(
    {},
  );

  useEffect(() => {
    if (profile) {
      profileForm.reset({
        fullName: profile.fullName ?? '',
        avatarUrl: profile.avatarUrl ?? '',
      });
    }
  }, [profile, profileForm]);

  useEffect(() => {
    if (settingsQuery.data) {
      setNotifSettings(settingsQuery.data);
    }
  }, [settingsQuery.data]);

  const watchedNewPassword = passwordForm.watch('newPassword');
  const passwordStrength = getPasswordStrength(watchedNewPassword);

  const onSaveProfile = async (values: ProfileFormValues) => {
    try {
      await updateProfile.mutateAsync({
        data: {
          fullName: values.fullName.trim(),
          avatarUrl: values.avatarUrl?.trim() || undefined,
        },
      });
      await queryClient.invalidateQueries({
        queryKey: getGetCurrentProfileQueryKey(),
      });
      toast.success('Профиль обновлён');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const onChangePassword = async (values: PasswordFormValues) => {
    try {
      await changePassword.mutateAsync({
        data: {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        },
      });
      passwordForm.reset();
      toast.success('Пароль успешно изменён');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  const handleSaveNotifications = async () => {
    try {
      await updateSettings.mutateAsync({ data: notifSettings });
      await queryClient.invalidateQueries({
        queryKey: getGetNotificationSettingsQueryKey(),
      });
      toast.success('Настройки уведомлений сохранены');
    } catch (error) {
      toast.error(parseApiError(error).message);
    }
  };

  if (profileQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (profileQuery.isError || !profile) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <Alert variant="destructive">
          <AlertDescription>
            {parseApiError(profileQuery.error).message}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Профиль</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Личные данные, безопасность аккаунта и настройки уведомлений.
        </p>
      </div>

      <Tabs defaultValue="personal" className="space-y-6">
        <TabsList>
          <TabsTrigger value="personal">Личные данные</TabsTrigger>
          <TabsTrigger value="security">Безопасность</TabsTrigger>
          <TabsTrigger value="notifications">Уведомления</TabsTrigger>
        </TabsList>

        <TabsContent value="personal">
          <Card className="gap-4 py-5">
            <CardHeader>
              <CardTitle className="text-base">Профиль пользователя</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted-foreground">{profile.email}</span>
                <Badge variant="outline">
                  {profile.emailVerified
                    ? 'Email подтверждён'
                    : 'Email не подтверждён'}
                </Badge>
                {profile.isAdmin ? (
                  <Badge variant="secondary">Администратор</Badge>
                ) : null}
                <span className="text-xs text-muted-foreground">
                  Регистрация: {formatShortDate(profile.createdAt)}
                </span>
              </div>

              <form
                onSubmit={profileForm.handleSubmit(onSaveProfile)}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="profile-fullname">Имя и фамилия</Label>
                  <Input
                    id="profile-fullname"
                    {...profileForm.register('fullName')}
                  />
                  {profileForm.formState.errors.fullName ? (
                    <p className="text-xs text-destructive">
                      {profileForm.formState.errors.fullName.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="profile-avatar">URL аватара</Label>
                  <Input
                    id="profile-avatar"
                    placeholder="https://..."
                    {...profileForm.register('avatarUrl')}
                  />
                </div>

                <Button type="submit" disabled={updateProfile.isPending}>
                  {updateProfile.isPending ? 'Сохранение...' : 'Сохранить'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security">
          <Card className="gap-4 py-5">
            <CardHeader>
              <CardTitle className="text-base">Смена пароля</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={passwordForm.handleSubmit(onChangePassword)}
                className="max-w-md space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="current-password">Текущий пароль</Label>
                  <Input
                    id="current-password"
                    type="password"
                    {...passwordForm.register('currentPassword')}
                  />
                  {passwordForm.formState.errors.currentPassword ? (
                    <p className="text-xs text-destructive">
                      {passwordForm.formState.errors.currentPassword.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="new-password">Новый пароль</Label>
                  <Input
                    id="new-password"
                    type="password"
                    {...passwordForm.register('newPassword')}
                  />
                  {watchedNewPassword ? (
                    <p className="text-xs text-muted-foreground">
                      Надёжность: {passwordStrength.label}
                    </p>
                  ) : null}
                  {passwordForm.formState.errors.newPassword ? (
                    <p className="text-xs text-destructive">
                      {passwordForm.formState.errors.newPassword.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Повторите пароль</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    {...passwordForm.register('confirmPassword')}
                  />
                  {passwordForm.formState.errors.confirmPassword ? (
                    <p className="text-xs text-destructive">
                      {passwordForm.formState.errors.confirmPassword.message}
                    </p>
                  ) : null}
                </div>

                <Button type="submit" disabled={changePassword.isPending}>
                  {changePassword.isPending
                    ? 'Обновление...'
                    : 'Обновить пароль'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card className="gap-4 py-5">
            <CardHeader>
              <CardTitle className="text-base">
                Каналы и события уведомлений
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {settingsQuery.isLoading ? (
                <Skeleton className="h-40 w-full" />
              ) : (
                <>
                  <div className="flex flex-wrap gap-6">
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={Boolean(notifSettings.inAppEnabled)}
                        onCheckedChange={(checked) =>
                          setNotifSettings((prev) => ({
                            ...prev,
                            inAppEnabled: checked === true,
                          }))
                        }
                      />
                      <span>Внутри приложения (In-App)</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={Boolean(notifSettings.emailEnabled)}
                        onCheckedChange={(checked) =>
                          setNotifSettings((prev) => ({
                            ...prev,
                            emailEnabled: checked === true,
                          }))
                        }
                      />
                      <span>По электронной почте (Email)</span>
                    </label>
                  </div>

                  <div className="divide-y rounded-lg border text-sm">
                    <div className="grid grid-cols-3 bg-muted/30 px-4 py-2.5 text-xs font-medium text-muted-foreground">
                      <span>Событие</span>
                      <span className="text-center">In-App</span>
                      <span className="text-center">Email</span>
                    </div>
                    {EVENT_ROWS.map((row) => {
                      const channel = notifSettings.events?.[row.key] ?? {};
                      return (
                        <div
                          key={row.key}
                          className="grid grid-cols-3 items-center px-4 py-2.5"
                        >
                          <span>{row.label}</span>
                          <div className="flex justify-center">
                            <Checkbox
                              checked={Boolean(channel.inApp)}
                              onCheckedChange={(checked) =>
                                setNotifSettings((prev) => ({
                                  ...prev,
                                  events: {
                                    ...prev.events,
                                    [row.key]: {
                                      ...prev.events?.[row.key],
                                      inApp: checked === true,
                                    },
                                  },
                                }))
                              }
                            />
                          </div>
                          <div className="flex justify-center">
                            <Checkbox
                              checked={Boolean(channel.email)}
                              onCheckedChange={(checked) =>
                                setNotifSettings((prev) => ({
                                  ...prev,
                                  events: {
                                    ...prev.events,
                                    [row.key]: {
                                      ...prev.events?.[row.key],
                                      email: checked === true,
                                    },
                                  },
                                }))
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <Button
                    type="button"
                    onClick={() => void handleSaveNotifications()}
                    disabled={updateSettings.isPending}
                  >
                    {updateSettings.isPending
                      ? 'Сохранение...'
                      : 'Сохранить настройки'}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
