from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import UserProfile


class UserRegistrationSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    email = serializers.EmailField(required=True)

    class Meta:
        model = User
        fields = ['username', 'email', 'password']

    def validate_email(self, value):
        # emails are not case sensitive. without this someone could register VICTIM@mail.com
        # and then the real victim@mail.com could not log in with their email anymore
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("This email is already registered.")
        return value

    def validate(self, attrs):
        # runs the validators from settings.py (too short, too common, only numbers...)
        user = User(username=attrs['username'], email=attrs['email'])
        try:
            validate_password(attrs['password'], user)
        except ValidationError as e:
            raise serializers.ValidationError({"password": list(e.messages)})
        return attrs

    def create(self, validated_data):
        # create_user saves the password as a hash
        user = User.objects.create_user(**validated_data)
        UserProfile.objects.create(user=user)
        return user


class UserProfileSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source='user.id')
    username = serializers.CharField(source='user.username')
    email = serializers.CharField(source='user.email')
    # only the sample patient has one
    first_name = serializers.CharField(source='user.first_name')

    class Meta:
        model = UserProfile
        fields = ['id', 'username', 'email', 'first_name', 'known_allergies', 'is_sample']


class LoginSerializer(TokenObtainPairSerializer):
    # the normal login only accepts the username, here the email works too
    def validate(self, attrs):
        name = attrs["username"].strip()
        if "@" in name:
            # first() because very old accounts can have the same email twice, the oldest one wins
            user = User.objects.filter(email__iexact=name).order_by("id").first()
            if user:
                attrs["username"] = user.username
        return super().validate(attrs)
